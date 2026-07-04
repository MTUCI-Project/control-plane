import { createRedisClient } from '../../lib/redis';
import { prisma } from '../../lib/prisma';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import {
    reconcileDailySchedules,
    reconcileOnAirStations,
    refillQueue,
} from './station.service';
import { markTtsFailed, markTtsReady } from './announcement.service';

type StopHandle = () => void;

function fieldsToObject(fields: string[]) {
    const result: Record<string, string> = {};
    for (let i = 0; i < fields.length; i += 2) {
        result[String(fields[i])] = String(fields[i + 1] ?? '');
    }
    return result;
}

function parsePayload(raw?: string) {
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

function extractNowPlaying(type: string, payload: any, previous: any) {
    const runtime = {
        ...(previous ?? {}),
    };

    switch (type) {
        case 'track.started':
        case 'track.playing': {
            const track = payload?.track ?? payload ?? {};

            runtime.currentTrack = {
                itemId: track.itemId ?? null,
                title: track.title ?? null,
                artist: track.artist ?? null,
                startedAt:
                    track.startedAt ??
                    payload?.startedAt ??
                    new Date().toISOString(),
                durationMs: numberOrNull(
                    track.durationMs ??
                        payload?.durationMs ??
                        track.metadata?.durationMs,
                ),
                metadata: track.metadata ?? {},
            };

            runtime.state = 'playing';
            break;
        }

        case 'track.finished':
            runtime.previousTrack = runtime.currentTrack ?? null;
            runtime.currentTrack = null;
            break;

        case 'station.started':
            runtime.state = 'playing';
            break;

        case 'station.stopped':
            runtime.state = 'stopped';
            runtime.currentTrack = null;
            break;

        case 'queue.updated':
            runtime.queue = payload?.tracks ?? payload?.queue ?? [];
            break;

        case 'queue.low':
            runtime.queueLength =
                payload?.remaining ??
                payload?.queueLength ??
                runtime.queueLength;
            break;
    }

    runtime.lastEvent = type;
    runtime.updatedAt = new Date().toISOString();

    return runtime;
}

export async function handleEngineEvent(fields: Record<string, string>) {
    const eventId = fields.eventId;
    if (!eventId) return;

    const existingEvent = await prisma.engineEvent.findUnique({
        where: { eventId },
    });

    if (existingEvent) {
        return;
    }

    const engineStationId = fields.stationId || null;
    const payload = parsePayload(fields.payload);
    const station = engineStationId
        ? await prisma.station.findUnique({ where: { id: engineStationId } })
        : null;

    await prisma.engineEvent
        .create({
            data: {
                eventId,
                type: fields.type || 'unknown',
                stationId: station?.id ?? null,
                engineStationId,
                instanceId: fields.instanceId || null,
                sequence: fields.sequence ? Number(fields.sequence) : null,
                correlationId: fields.correlationId || null,
                payload: payload as any,
                occurredAt: fields.timestamp
                    ? new Date(fields.timestamp)
                    : null,
                status: 'received',
            },
        })
        .catch((err: any) => {
            if (err?.code === 'P2002') return null;
            throw err;
        });

    if (station) {
        const runtime = extractNowPlaying(
            fields.type,
            payload,
            station.runtimeSnapshot,
        );

        await prisma.station.update({
            where: { id: station.id },
            data: {
                runtimeSnapshot: runtime as any,
                lastEngineEventId: eventId,
            },
        });
    }

    if (
        station &&
        ['queue.low', 'track.finished', 'media.failure'].includes(fields.type)
    ) {
        await refillQueue(station.id);
    }

    await prisma.engineEvent
        .update({
            where: { eventId },
            data: { status: 'processed', processedAt: new Date() },
        })
        .catch(() => undefined);
}

async function handleTtsEvent(fields: Record<string, string>) {
    const jobId = fields.jobId;
    if (!jobId) return;
    if (fields.status === 'ready') {
        await markTtsReady({
            jobId,
            bucket: fields.bucket,
            objectKey: fields.objectKey,
            versionId: fields.versionId || null,
        });
        return;
    }
    if (fields.status === 'failed') {
        await markTtsFailed({
            jobId,
            errorCode: fields.errorCode,
            errorMessage: fields.errorMessage,
        });
    }
}

function startStreamLoop(params: {
    stream: string;
    name: string;
    handler: (fields: Record<string, string>) => Promise<void>;
}): StopHandle {
    let stopped = false;
    let lastId = '0-0';

    // XREAD ... BLOCK occupies the Redis connection until it returns.
    // Never share this client with HTTP-path commands like rate limits, token
    // revocation checks or TTS enqueue, otherwise normal requests wait behind
    // the blocking stream reads.
    const streamRedis = createRedisClient({
        connectionName: `control-plane:stream:${params.stream}`,
        maxRetriesPerRequest: null,
    });

    async function tick() {
        while (!stopped) {
            try {
                const result = (await (streamRedis as any).xread(
                    'BLOCK',
                    5000,
                    'COUNT',
                    10,
                    'STREAMS',
                    params.stream,
                    lastId,
                )) as any;
                if (!result) continue;
                for (const [, messages] of result) {
                    for (const [id, fields] of messages) {
                        lastId = id;
                        await params.handler(fieldsToObject(fields));
                    }
                }
            } catch (err) {
                if (!stopped) {
                    logger.error({ err, stream: params.stream }, params.name);
                    await new Promise((resolve) => setTimeout(resolve, 1000));
                }
            }
        }
    }

    void tick();
    return () => {
        stopped = true;
        streamRedis.disconnect();
    };
}

export function startEngineEventConsumer() {
    return startStreamLoop({
        stream: env.ENGINE_EVENTS_STREAM,
        name: 'engine event consumer failed',
        handler: handleEngineEvent,
    });
}

export function startTtsEventConsumer() {
    return startStreamLoop({
        stream: env.TTS_EVENTS_STREAM,
        name: 'tts event consumer failed',
        handler: handleTtsEvent,
    });
}

export function startRadioRuntime() {
    const stops: StopHandle[] = [
        startEngineEventConsumer(),
        startTtsEventConsumer(),
    ];

    void reconcileOnAirStations().catch((err) => {
        logger.error({ err }, 'failed to reconcile radio-engine state');
    });

    const interval = setInterval(() => {
        void reconcileDailySchedules().catch((err) => {
            logger.error({ err }, 'failed to reconcile daily schedules');
        });
    }, 60_000);
    interval.unref();

    return () => {
        clearInterval(interval);
        for (const stop of stops) stop();
    };
}
