import { env } from '../../config/env';
import { redis } from '../../lib/redis';
import { prisma } from '../../lib/prisma';
import { apiError } from '../../http/errors/ApiError';
import { ensureStationOwner } from './station.shared';
import type { CurrentTrackDTO, StationRuntimeDTO } from '../../http/dto/radio.dto';

type RuntimeSource = StationRuntimeDTO['source'];

type RuntimeState = {
    state?: string | null;
    currentTrack?: any;
    previousTrack?: any;
    queueLength?: number | null;
    queue?: any[];
    visibleError?: VisibleStationError | null;
    lastEvent?: string | null;
    updatedAt?: string | null;
};

export type VisibleStationError = {
    code: string;
    message: string;
    itemId?: string | null;
    title?: string | null;
    occurredAt?: string | null;
};

function fieldsToObject(fields: string[]) {
    const result: Record<string, string> = {};
    for (let i = 0; i < fields.length; i += 2) {
        result[String(fields[i])] = String(fields[i + 1] ?? '');
    }
    return result;
}

function parsePayload(raw?: string): any {
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch {
        return raw;
    }
}

function numberOrNull(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim()) {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) return parsed;
    }
    return null;
}

function readTrackId(raw: any): string | null {
    if (!raw || typeof raw !== 'object') return null;
    return typeof raw.itemId === 'string'
        ? raw.itemId
        : typeof raw.id === 'string'
          ? raw.id
          : null;
}

function normalizeTrackSync(raw: any): CurrentTrackDTO | null {
    if (!raw || typeof raw !== 'object') return null;

    const startedAt =
        typeof raw.startedAt === 'string' && raw.startedAt.trim()
            ? raw.startedAt
            : null;
    const durationMs = numberOrNull(raw.durationMs ?? raw.metadata?.durationMs);
    const elapsedMs = startedAt
        ? Math.max(0, Date.now() - new Date(startedAt).getTime())
        : null;

    return {
        itemId: readTrackId(raw),
        title:
            typeof raw.title === 'string'
                ? raw.title
                : typeof raw.name === 'string'
                  ? raw.name
                  : null,
        artist: typeof raw.artist === 'string' ? raw.artist : null,
        startedAt,
        durationMs,
        elapsedMs,
        progress:
            elapsedMs !== null && durationMs && durationMs > 0
                ? Math.min(1, elapsedMs / durationMs)
                : null,
        metadata:
            raw.metadata && typeof raw.metadata === 'object' ? raw.metadata : {},
    };
}

async function normalizeTrack(raw: any): Promise<CurrentTrackDTO | null> {
    const track = normalizeTrackSync(raw);
    if (!track?.itemId) return track;

    if (track.durationMs && track.title && track.artist) return track;

    const stored = await prisma.playlistItem.findUnique({
        where: { id: track.itemId },
        select: {
            title: true,
            artist: true,
            durationMs: true,
            metadata: true,
        },
    });
    if (!stored) return track;

    const durationMs = track.durationMs ?? stored.durationMs ?? null;
    const elapsedMs = track.elapsedMs;

    return {
        ...track,
        title: track.title ?? stored.title ?? null,
        artist: track.artist ?? stored.artist ?? null,
        durationMs,
        progress:
            elapsedMs !== null && durationMs && durationMs > 0
                ? Math.min(1, elapsedMs / durationMs)
                : null,
        metadata: {
            ...(stored.metadata && typeof stored.metadata === 'object'
                ? (stored.metadata as Record<string, any>)
                : {}),
            ...track.metadata,
        },
    };
}

async function normalizeRuntime(params: {
    stationId: string;
    desiredState: StationRuntimeDTO['desiredState'];
    streamUrl: string | null;
    runtime: RuntimeState;
    source: RuntimeSource;
}): Promise<StationRuntimeDTO> {
    return {
        stationId: params.stationId,
        desiredState: params.desiredState,
        state: params.runtime.state ?? null,
        streamUrl: params.streamUrl,
        currentTrack: await normalizeTrack(params.runtime.currentTrack),
        previousTrack: await normalizeTrack(params.runtime.previousTrack),
        queueLength:
            typeof params.runtime.queueLength === 'number'
                ? params.runtime.queueLength
                : Array.isArray(params.runtime.queue)
                  ? params.runtime.queue.length
                  : null,
        queue: Array.isArray(params.runtime.queue) ? params.runtime.queue : [],
        visibleError: params.runtime.visibleError ?? null,
        lastEvent: params.runtime.lastEvent ?? null,
        updatedAt: params.runtime.updatedAt ?? null,
        source: params.source,
    };
}

function visibleErrorFromPayload(payload: any, timestamp?: string): VisibleStationError {
    const track = payload?.track ?? payload?.media ?? {};
    return {
        code:
            typeof payload?.code === 'string'
                ? payload.code
                : typeof payload?.errorCode === 'string'
                  ? payload.errorCode
                  : 'MEDIA_FAILURE',
        message:
            typeof payload?.message === 'string'
                ? payload.message
                : typeof payload?.errorMessage === 'string'
                  ? payload.errorMessage
                  : 'Track could not be played',
        itemId: readTrackId(track),
        title: typeof track?.title === 'string' ? track.title : null,
        occurredAt: timestamp ?? null,
    };
}

function eventToRuntime(fields: Record<string, string>): RuntimeState | null {
    const type = fields.type || 'unknown';
    const payload = parsePayload(fields.payload);
    const timestamp = fields.timestamp ?? fields.occurredAt ?? new Date().toISOString();

    switch (type) {
        case 'track.started':
        case 'track.playing': {
            const track = payload?.track ?? payload ?? {};
            return {
                state: 'playing',
                currentTrack: {
                    itemId: track.itemId ?? track.id ?? null,
                    title: track.title ?? null,
                    artist: track.artist ?? null,
                    startedAt: track.startedAt ?? payload?.startedAt ?? timestamp,
                    durationMs:
                        track.durationMs ??
                        payload?.durationMs ??
                        track.metadata?.durationMs ??
                        null,
                    metadata: track.metadata ?? {},
                },
                lastEvent: type,
                updatedAt: timestamp,
            };
        }

        case 'media.failure':
            return {
                state: null,
                currentTrack: null,
                previousTrack: payload?.track ?? null,
                visibleError: visibleErrorFromPayload(payload, timestamp),
                lastEvent: type,
                updatedAt: timestamp,
            };

        case 'track.finished':
        case 'station.started':
        case 'station.stopped':
            return {
                state:
                    type === 'station.stopped'
                        ? 'stopped'
                        : type === 'station.started'
                          ? 'playing'
                          : null,
                currentTrack: null,
                previousTrack: payload?.track ?? null,
                lastEvent: type,
                updatedAt: timestamp,
            };

        case 'queue.updated':
            return {
                queue: payload?.tracks ?? payload?.queue ?? [],
                queueLength:
                    payload?.queueLength ??
                    payload?.remaining ??
                    (Array.isArray(payload?.tracks)
                        ? payload.tracks.length
                        : Array.isArray(payload?.queue)
                          ? payload.queue.length
                          : null),
                lastEvent: type,
                updatedAt: timestamp,
            };

        case 'queue.low':
            return {
                queueLength: payload?.remaining ?? payload?.queueLength ?? null,
                lastEvent: type,
                updatedAt: timestamp,
            };

        default:
            return null;
    }
}

export async function findCurrentTrackInEngineEvents(params: {
    stationId: string;
    limit?: number;
}): Promise<RuntimeState | null> {
    const limit = Math.max(1, Math.min(params.limit ?? 250, 1000));
    const rows = (await (redis as any).xrevrange(
        env.ENGINE_EVENTS_STREAM,
        '+',
        '-',
        'COUNT',
        limit,
    )) as Array<[string, string[]]>;

    const queueHints: RuntimeState = {};
    let latestVisibleError: VisibleStationError | null = null;

    for (const [, fields] of rows ?? []) {
        const event = fieldsToObject(fields);
        if ((event.stationId || event.engineStationId) !== params.stationId) {
            continue;
        }

        const runtime = eventToRuntime(event);
        if (!runtime) continue;

        if (Array.isArray(runtime.queue)) {
            queueHints.queue = runtime.queue;
        }
        if (typeof runtime.queueLength === 'number') {
            queueHints.queueLength = runtime.queueLength;
        }
        if (runtime.visibleError && !latestVisibleError) {
            latestVisibleError = runtime.visibleError;
        }

        const isQueueHint =
            runtime.lastEvent === 'queue.updated' ||
            runtime.lastEvent === 'queue.low';
        if (isQueueHint) continue;

        return {
            ...runtime,
            visibleError: latestVisibleError ?? runtime.visibleError,
            queue: queueHints.queue ?? runtime.queue,
            queueLength: queueHints.queueLength ?? runtime.queueLength,
        };
    }

    return Object.keys(queueHints).length || latestVisibleError
        ? { ...queueHints, visibleError: latestVisibleError }
        : null;
}

export async function getStationRuntimeForOwner(
    userId: string,
    stationId: string,
): Promise<StationRuntimeDTO> {
    const station = await ensureStationOwner(stationId, userId);
    const runtimeFromRedis = await findCurrentTrackInEngineEvents({ stationId });

    if (runtimeFromRedis) {
        return normalizeRuntime({
            stationId: station.id,
            desiredState: station.desiredState,
            streamUrl: station.streamUrl,
            runtime: runtimeFromRedis,
            source: 'redis',
        });
    }

    return normalizeRuntime({
        stationId: station.id,
        desiredState: station.desiredState,
        streamUrl: station.streamUrl,
        runtime:
            station.runtimeSnapshot && typeof station.runtimeSnapshot === 'object'
                ? (station.runtimeSnapshot as RuntimeState)
                : {},
        source: station.runtimeSnapshot ? 'snapshot' : 'none',
    });
}

export async function getPublicStationRuntimeBySlug(
    slug: string,
): Promise<StationRuntimeDTO> {
    const station = await prisma.station.findFirst({
        where: { slug, deletedAt: null, isPublic: true },
        select: {
            id: true,
            desiredState: true,
            streamUrl: true,
            runtimeSnapshot: true,
        },
    });

    if (!station) throw apiError(404, 'STATION_NOT_FOUND', 'Station not found');

    const runtimeFromRedis = await findCurrentTrackInEngineEvents({
        stationId: station.id,
    });

    if (runtimeFromRedis) {
        return normalizeRuntime({
            stationId: station.id,
            desiredState: station.desiredState,
            streamUrl: station.streamUrl,
            runtime: runtimeFromRedis,
            source: 'redis',
        });
    }

    return normalizeRuntime({
        stationId: station.id,
        desiredState: station.desiredState,
        streamUrl: station.streamUrl,
        runtime:
            station.runtimeSnapshot && typeof station.runtimeSnapshot === 'object'
                ? (station.runtimeSnapshot as RuntimeState)
                : {},
        source: station.runtimeSnapshot ? 'snapshot' : 'none',
    });
}
