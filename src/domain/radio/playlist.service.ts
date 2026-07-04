import { randomUUID } from 'crypto';

import { buildPlaylistItemKey } from '../../storage/media/keyBuilder';
import { uploadAudioObject } from '../../storage/media/audio.service';
import { prisma } from '../../lib/prisma';
import { refillIfActive } from './playback.service';
import { reorderOwnedPlaylist } from './playlistOrder.service';
import { ensurePlaylistOwner, ensureStationOwner } from './station.shared';

export async function createPlaylist(
    userId: string,
    stationId: string,
    input: any,
) {
    await ensureStationOwner(stationId, userId);
    return prisma.playlist.create({
        data: {
            stationId,
            name: input.name,
            description: input.description ?? null,
        },
        include: { items: { orderBy: { position: 'asc' } } },
    });
}

export async function listPlaylists(userId: string, stationId: string) {
    await ensureStationOwner(stationId, userId);
    return prisma.playlist.findMany({
        where: { stationId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: { items: { orderBy: { position: 'asc' } } },
    });
}

export async function updatePlaylist(
    userId: string,
    playlistId: string,
    input: any,
) {
    const playlist = await ensurePlaylistOwner(playlistId, userId);
    return prisma.playlist.update({
        where: { id: playlist.id },
        data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined
                ? { description: input.description ?? null }
                : {}),
        },
        include: { items: { orderBy: { position: 'asc' } } },
    });
}

export async function deletePlaylist(userId: string, playlistId: string) {
    const playlist = await ensurePlaylistOwner(playlistId, userId);
    await prisma.playlist.update({
        where: { id: playlist.id },
        data: { deletedAt: new Date() },
    });
    await refillIfActive(playlist.stationId);
}

export async function uploadPlaylistItem(params: {
    userId: string;
    playlistId: string;
    file: Express.Multer.File;
    title?: string;
    artist?: string;
}) {
    const playlist = await ensurePlaylistOwner(
        params.playlistId,
        params.userId,
    );
    const nextPosition =
        (await prisma.playlistItem.count({
            where: { playlistId: params.playlistId },
        })) + 1;
    const itemId = randomUUID();
    const objectKey = buildPlaylistItemKey({
        stationId: playlist.stationId,
        playlistId: playlist.id,
        itemId,
        filename: params.file.originalname,
    });
    const uploaded = await uploadAudioObject({ file: params.file, objectKey });
    const item = await prisma.playlistItem.create({
        data: {
            id: itemId,
            playlistId: playlist.id,
            position: nextPosition,
            title: params.title ?? params.file.originalname,
            artist: params.artist ?? null,
            bucket: uploaded.bucket,
            objectKey: uploaded.objectKey,
            mimeType: uploaded.mimeType,
            sizeBytes: uploaded.sizeBytes,
            durationMs: uploaded.durationMs,
        },
    });
    await refillIfActive(playlist.stationId);
    return item;
}

export async function reorderPlaylistItems(
    userId: string,
    playlistId: string,
    itemIds: string[],
) {
    const playlist = await ensurePlaylistOwner(playlistId, userId);
    await reorderOwnedPlaylist({
        playlistId,
        stationId: playlist.stationId,
        itemIds,
    });
}
