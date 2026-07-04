import { randomInt, randomUUID } from 'crypto';

import { logger } from '../../config/logger';
import { apiError } from '../../http/errors/ApiError';
import { prisma } from '../../lib/prisma';
import { radioEngine, type EngineTrack } from './engine.client';
import {
    defaultAnnouncementProfile,
    defaultTransitionDefaults,
    engineMount,
    ensureStationOwner,
    jsonOrDefault,
    publicStreamUrl,
    stationModel,
} from './station.shared';
import {
    applyScheduleIfOnAir,
    getDailySchedule,
    resolveScheduledPlaylist,
} from './schedule.service';

export async function setDailySchedule(
    userId: string,
    stationId: string,
    slots: Array<{ playlistId: string; startMinute: number; label?: string }>,
) {
    await ensureStationOwner(stationId, userId);
    const playlistIds = Array.from(new Set(slots.map((s) => s.playlistId)));
    const count = await prisma.playlist.count({
        where: { id: { in: playlistIds }, stationId, deletedAt: null },
    });
    if (count !== playlistIds.length) {
        throw apiError(
            400,
            'INVALID_SCHEDULE',
            'All playlists must belong to station',
        );
    }
    await prisma.$transaction([
        prisma.dailyScheduleSlot.deleteMany({ where: { stationId } }),
        ...slots.map((slot) =>
            prisma.dailyScheduleSlot.create({
                data: {
                    stationId,
                    playlistId: slot.playlistId,
                    startMinute: slot.startMinute,
                    label: slot.label ?? null,
                },
            }),
        ),
    ]);
    await applyScheduleIfOnAir(stationId);
    await refillIfActive(stationId);
    return getDailySchedule(userId, stationId);
}

export async function setActivePlaylist(
    userId: string,
    stationId: string,
    playlistId: string,
    switchMode: 'after_current' | 'immediate',
) {
    const station = await ensureStationOwner(stationId, userId);
    const playlist = await prisma.playlist.findFirst({
        where: { id: playlistId, stationId, deletedAt: null },
    });
    if (!playlist) {
        throw apiError(404, 'PLAYLIST_NOT_FOUND', 'Playlist not found');
    }
    const updated = await stationModel.update({
        where: { id: station.id },
        data: {
            activePlaylistId: playlist.id,
            pendingPlaylistId: null,
            pendingSwitchMode: null,
            shuffleCursor: null,
        },
    });
    if (updated.desiredState === 'on_air') {
        await refillQueue(updated.id);
        if (switchMode === 'immediate') await radioEngine.skip(updated.id);
    }
    return updated;
}

export async function startStation(userId: string, stationId: string) {
    const station = await ensureStationOwner(stationId, userId);
    const playlistId =
        (await resolveScheduledPlaylist(station.id)) ?? station.activePlaylistId;
    if (!playlistId) {
        throw apiError(
            400,
            'NO_ACTIVE_PLAYLIST',
            'Select playlist before start',
        );
    }
    await stationModel.update({
        where: { id: station.id },
        data: {
            activePlaylistId: playlistId,
            desiredState: 'on_air',
            shuffleCursor: null,
        },
    });
    await upsertEngineStation(station.id);
    await refillQueue(station.id);
    await radioEngine.play(station.id);
    return stationModel.findUnique({ where: { id: station.id } });
}

export async function stopStation(userId: string, stationId: string) {
    const station = await ensureStationOwner(stationId, userId);
    await stationModel.update({
        where: { id: station.id },
        data: { desiredState: 'stopped' },
    });
    await radioEngine.stop(station.id);
}

export async function skipStation(userId: string, stationId: string) {
    const station = await ensureStationOwner(stationId, userId);
    await radioEngine.skip(station.id);
}

export async function upsertEngineStation(stationId: string) {
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (!station || station.deletedAt) return;
    await radioEngine.upsertStation(station.id, {
        name: station.name,
        description: station.description,
        genre: station.genre,
        public: station.isPublic,
        mount: engineMount(station.id),
        transitionDefaults: jsonOrDefault(
            station.transitionDefaults,
            defaultTransitionDefaults,
        ),
        announcementProfile: jsonOrDefault(
            station.announcementProfile,
            defaultAnnouncementProfile,
        ),
        output: { bitrateKbps: station.outputBitrateKbps },
    });
    await stationModel.update({
        where: { id: station.id },
        data: {
            mount: engineMount(station.id),
            streamUrl: publicStreamUrl(station),
        },
    });
}

function randomizeItems<T>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = randomInt(i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function cursorItemIds(cursor: unknown): string[] {
    if (!cursor || typeof cursor !== 'object') return [];
    const order = (cursor as any).order;
    return Array.isArray(order) && order.every((id) => typeof id === 'string')
        ? order
        : [];
}

async function buildSequentialQueue(station: any, items: any[]) {
    const cursor =
        typeof station.shuffleCursor === 'object' &&
        station.shuffleCursor !== null &&
        'nextIndex' in station.shuffleCursor
            ? Number((station.shuffleCursor as any).nextIndex)
            : 0;

    const selected = Array.from({ length: 5 }, (_, i) => {
        return items[(cursor + i) % items.length];
    });

    await stationModel.update({
        where: { id: station.id },
        data: {
            shuffleCursor: {
                mode: 'sequential',
                nextIndex: (cursor + selected.length) % items.length,
            },
        },
    });

    return selected;
}

async function buildShuffleQueue(station: any, items: any[]) {
    const itemById = new Map(items.map((item) => [item.id, item]));
    const itemIds = items.map((item) => item.id);
    const cursor = station.shuffleCursor as any;
    const currentOrder = cursorItemIds(cursor).filter((id) => itemById.has(id));
    const samePlaylist =
        cursor?.mode === 'shuffle' &&
        cursor?.playlistId === station.activePlaylistId &&
        currentOrder.length === itemIds.length &&
        itemIds.every((id) => currentOrder.includes(id));

    let order = samePlaylist ? currentOrder : randomizeItems(itemIds);
    let nextIndex = samePlaylist && Number.isFinite(Number(cursor?.nextIndex))
        ? Number(cursor.nextIndex)
        : 0;
    let seed = samePlaylist && typeof cursor?.seed === 'string'
        ? cursor.seed
        : randomUUID();

    const selectedIds: string[] = [];
    while (selectedIds.length < 5) {
        if (nextIndex >= order.length) {
            order = randomizeItems(itemIds);
            nextIndex = 0;
            seed = randomUUID();
        }
        selectedIds.push(order[nextIndex]);
        nextIndex += 1;
    }

    await stationModel.update({
        where: { id: station.id },
        data: {
            shuffleCursor: {
                mode: 'shuffle',
                playlistId: station.activePlaylistId,
                seed,
                order,
                nextIndex,
                updatedAt: new Date().toISOString(),
            },
        },
    });

    return selectedIds.map((id) => itemById.get(id)).filter(Boolean);
}

async function buildQueue(stationId: string): Promise<EngineTrack[]> {
    const station = await stationModel.findUnique({
        where: { id: stationId },
        include: {
            activePlaylist: {
                include: { items: { orderBy: { position: 'asc' } } },
            },
        },
    });
    if (!station?.activePlaylist?.items.length) return [];
    const items = [...station.activePlaylist.items];

    const selected =
        station.playbackMode === 'shuffle'
            ? await buildShuffleQueue(station, items)
            : await buildSequentialQueue(station, items);

    return selected.slice(0, 5).map((item) => ({
        itemId: item.id,
        media: {
            bucket: item.bucket,
            objectKey: item.objectKey,
            versionId: item.versionId,
        },
        title: item.title,
        artist: item.artist,
        metadata: {
            playlistId: station.activePlaylistId ?? '',
            stationId: station.id,
            durationMs: item.durationMs == null ? '' : String(item.durationMs),
        },
        transitionIn: { type: 'crossfade', durationMs: 2500 },
    }));
}

export async function refillQueue(stationId: string) {
    await applyScheduleIfOnAir(stationId);

    const station = await stationModel.update({
        where: { id: stationId },
        data: { queueRevision: { increment: 1 } },
    });

    if (!station || station.desiredState !== 'on_air') {
        logger.debug({ stationId }, 'Queue refill skipped: station is not on air');
        return;
    }

    const tracks = await buildQueue(stationId);
    if (!tracks.length) {
        logger.warn({ stationId }, 'Queue refill built an empty track list');
    }

    const revision = station.queueRevision;
    await radioEngine.replaceQueue({ stationId, revision, tracks });
    logger.debug({ stationId, revision, tracks: tracks.length }, 'Queue refilled');
}

export async function refillIfActive(stationId: string) {
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (station?.desiredState === 'on_air') await refillQueue(stationId);
}

export async function reconcileOnAirStations() {
    const stations = await prisma.station.findMany({
        where: { desiredState: 'on_air', deletedAt: null },
        select: { id: true },
    });
    for (const station of stations) {
        await upsertEngineStation(station.id);
        await refillQueue(station.id);
        await radioEngine.play(station.id);
    }
}

export async function reconcileDailySchedules() {
    const stations = await prisma.station.findMany({
        where: { desiredState: 'on_air', deletedAt: null },
        select: { id: true },
    });
    for (const station of stations) {
        const changed = await applyScheduleIfOnAir(station.id);
        if (changed) await refillQueue(station.id);
    }
}
