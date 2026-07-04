import { randomUUID } from 'crypto';

import { apiError } from '../../http/errors/ApiError';
import { prisma } from '../../lib/prisma';
import { refillIfActive } from './playback.service';
import { getStationRuntimeForOwner } from './nowPlaying.service';
import {
    applyPlaylistItemOrder,
    compactPlaylistPositions,
    reorderOwnedPlaylist,
    shuffleIds,
} from './playlistOrder.service';
import { ensurePlaylistOwner, ensureStationOwner } from './station.shared';

function trackWhereForUser(userId: string, filters?: {
    stationId?: string;
    playlistId?: string;
    q?: string;
}) {
    return {
        ...(filters?.playlistId ? { playlistId: filters.playlistId } : {}),
        ...(filters?.q
            ? {
                  OR: [
                      { title: { contains: filters.q, mode: 'insensitive' } },
                      { artist: { contains: filters.q, mode: 'insensitive' } },
                  ],
              }
            : {}),
        playlist: {
            deletedAt: null,
            ...(filters?.stationId ? { stationId: filters.stationId } : {}),
            station: { ownerId: userId, deletedAt: null },
        },
    } as any;
}

function toLibraryTrack(row: any) {
    return {
        id: row.id,
        playlistId: row.playlistId,
        position: row.position,
        title: row.title,
        artist: row.artist,
        durationMs: row.durationMs,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
        bucket: row.bucket,
        objectKey: row.objectKey,
        versionId: row.versionId,
        metadata: row.metadata,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        stationId: row.playlist.stationId,
        stationName: row.playlist.station.name,
        stationSlug: row.playlist.station.slug,
        playlistName: row.playlist.name,
    };
}

export async function listLibraryTracks(params: {
    userId: string;
    stationId?: string;
    playlistId?: string;
    q?: string;
    limit?: number;
    offset?: number;
}) {
    const limit = Math.max(1, Math.min(params.limit ?? 50, 200));
    const offset = Math.max(0, params.offset ?? 0);
    const where = trackWhereForUser(params.userId, params);

    const [items, total] = await Promise.all([
        prisma.playlistItem.findMany({
            where,
            include: {
                playlist: {
                    select: {
                        id: true,
                        name: true,
                        stationId: true,
                        station: {
                            select: { id: true, name: true, slug: true },
                        },
                    },
                },
            },
            orderBy: [{ createdAt: 'desc' }, { position: 'asc' }],
            take: limit,
            skip: offset,
        }),
        prisma.playlistItem.count({ where }),
    ]);

    return { items: items.map(toLibraryTrack), total, limit, offset };
}

export async function getLibraryTrack(userId: string, trackId: string) {
    const item = await prisma.playlistItem.findFirst({
        where: { id: trackId, ...trackWhereForUser(userId) },
        include: {
            playlist: {
                select: {
                    id: true,
                    name: true,
                    stationId: true,
                    station: { select: { id: true, name: true, slug: true } },
                },
            },
        },
    });
    if (!item) throw apiError(404, 'TRACK_NOT_FOUND', 'Track not found');
    return toLibraryTrack(item);
}

export async function updateLibraryTrack(
    userId: string,
    trackId: string,
    input: { title?: string; artist?: string; metadata?: Record<string, any> },
) {
    const current = await getLibraryTrack(userId, trackId);
    const updated = await prisma.playlistItem.update({
        where: { id: current.id },
        data: {
            ...(input.title !== undefined ? { title: input.title || null } : {}),
            ...(input.artist !== undefined ? { artist: input.artist || null } : {}),
            ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
        },
        include: {
            playlist: {
                select: {
                    id: true,
                    name: true,
                    stationId: true,
                    station: { select: { id: true, name: true, slug: true } },
                },
            },
        },
    });
    await refillIfActive(updated.playlist.stationId);
    return toLibraryTrack(updated);
}

export async function deleteLibraryTrack(userId: string, trackId: string) {
    const current = await getLibraryTrack(userId, trackId);
    await prisma.playlistItem.delete({ where: { id: current.id } });
    await compactPlaylistPositions(current.playlistId);
    await refillIfActive(current.stationId);
}

async function getActivePlaylistForStation(userId: string, stationId: string) {
    const station = await ensureStationOwner(stationId, userId);
    if (!station.activePlaylistId) {
        throw apiError(
            400,
            'NO_ACTIVE_PLAYLIST',
            'Select active playlist before managing the queue',
        );
    }
    const playlist = await ensurePlaylistOwner(station.activePlaylistId, userId);
    return { station, playlist };
}

export async function getStationQueue(userId: string, stationId: string) {
    const { playlist } = await getActivePlaylistForStation(userId, stationId);
    const items = await prisma.playlistItem.findMany({
        where: { playlistId: playlist.id },
        orderBy: { position: 'asc' },
    });
    return { stationId, playlistId: playlist.id, items };
}

export async function reorderStationQueue(
    userId: string,
    stationId: string,
    itemIds: string[],
) {
    const { playlist } = await getActivePlaylistForStation(userId, stationId);
    await reorderOwnedPlaylist({ playlistId: playlist.id, stationId, itemIds });
    return getStationQueue(userId, stationId);
}

export async function removeStationQueueItem(
    userId: string,
    stationId: string,
    itemId: string,
) {
    const { playlist } = await getActivePlaylistForStation(userId, stationId);
    const item = await prisma.playlistItem.findFirst({
        where: { id: itemId, playlistId: playlist.id },
        select: { id: true },
    });
    if (!item) throw apiError(404, 'QUEUE_ITEM_NOT_FOUND', 'Queue item not found');

    await prisma.playlistItem.delete({ where: { id: item.id } });
    await compactPlaylistPositions(playlist.id);
    await refillIfActive(stationId);
}

async function nextInsertPosition(params: {
    userId: string;
    stationId: string;
    playlistId: string;
}) {
    const runtime = await getStationRuntimeForOwner(params.userId, params.stationId);
    const currentItemId = runtime.currentTrack?.itemId;
    if (!currentItemId) return 1;

    const current = await prisma.playlistItem.findFirst({
        where: { id: currentItemId, playlistId: params.playlistId },
        select: { position: true },
    });
    return current ? current.position + 1 : 1;
}

export async function addTrackNextInStationQueue(
    userId: string,
    stationId: string,
    sourceTrackId: string,
) {
    const { playlist } = await getActivePlaylistForStation(userId, stationId);
    const source = await getLibraryTrack(userId, sourceTrackId);
    const currentItems = await prisma.playlistItem.findMany({
        where: { playlistId: playlist.id },
        select: { id: true },
        orderBy: { position: 'asc' },
    });
    const insertAt = Math.max(
        1,
        Math.min(
            await nextInsertPosition({ userId, stationId, playlistId: playlist.id }),
            currentItems.length + 1,
        ),
    );

    let queuedId = source.id;
    if (source.playlistId !== playlist.id) {
        const tempPosition = currentItems.length + 10_000;
        const created = await prisma.playlistItem.create({
            data: {
                id: randomUUID(),
                playlistId: playlist.id,
                position: tempPosition,
                title: source.title,
                artist: source.artist,
                durationMs: source.durationMs,
                mimeType: source.mimeType,
                sizeBytes: source.sizeBytes,
                bucket: source.bucket,
                objectKey: source.objectKey,
                versionId: source.versionId,
                metadata: {
                    ...(source.metadata && typeof source.metadata === 'object'
                        ? source.metadata
                        : {}),
                    sourceTrackId: source.id,
                },
            },
        });
        queuedId = created.id;
    }

    const idsWithoutQueued = currentItems
        .map((item: { id: string }) => item.id)
        .filter((id: string) => id !== queuedId);
    idsWithoutQueued.splice(insertAt - 1, 0, queuedId);
    await applyPlaylistItemOrder(playlist.id, idsWithoutQueued);
    await refillIfActive(stationId);

    return prisma.playlistItem.findUnique({ where: { id: queuedId } });
}

export async function shuffleStationQueue(userId: string, stationId: string) {
    const { playlist } = await getActivePlaylistForStation(userId, stationId);
    const items = await prisma.playlistItem.findMany({
        where: { playlistId: playlist.id },
        select: { id: true },
        orderBy: { position: 'asc' },
    });
    const seed = randomUUID();
    const itemIds = shuffleIds(items).map((item) => item.id);
    await applyPlaylistItemOrder(playlist.id, itemIds);
    await prisma.station.update({
        where: { id: stationId },
        data: {
            playbackMode: 'shuffle',
            shuffleCursor: {
                mode: 'shuffle',
                playlistId: playlist.id,
                seed,
                order: itemIds,
                nextIndex: 0,
                updatedAt: new Date().toISOString(),
            },
        },
    });
    await refillIfActive(stationId);
    return { status: 'ok' as const, seed, itemIds };
}
