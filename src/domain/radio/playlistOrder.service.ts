import { randomInt } from 'crypto';

import { apiError } from '../../http/errors/ApiError';
import { prisma } from '../../lib/prisma';
import { refillIfActive } from './playback.service';

export function shuffleIds<T extends { id: string }>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = randomInt(i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

export async function applyPlaylistItemOrder(
    playlistId: string,
    itemIds: string[],
) {
    if (!itemIds.length) return;

    await prisma.$transaction([
        ...itemIds.map((id, index) =>
            prisma.playlistItem.update({
                where: { id },
                data: { position: -1 * (index + 1) },
            }),
        ),
        ...itemIds.map((id, index) =>
            prisma.playlistItem.update({
                where: { id },
                data: { position: index + 1 },
            }),
        ),
    ]);
}

export async function compactPlaylistPositions(playlistId: string) {
    const items = await prisma.playlistItem.findMany({
        where: { playlistId },
        select: { id: true },
        orderBy: { position: 'asc' },
    });
    await applyPlaylistItemOrder(playlistId, items.map((item: { id: string }) => item.id));
}

export async function validateCompletePlaylistOrder(
    playlistId: string,
    itemIds: string[],
) {
    const existing = await prisma.playlistItem.findMany({
        where: { playlistId },
        select: { id: true },
    });
    const existingIds = new Set(existing.map((i: { id: string }) => i.id));
    const requestedIds = new Set(itemIds);

    if (
        itemIds.length !== existing.length ||
        requestedIds.size !== itemIds.length ||
        itemIds.some((id) => !existingIds.has(id))
    ) {
        throw apiError(
            400,
            'INVALID_ITEM_ORDER',
            'Item list must include every playlist item exactly once',
        );
    }
}

export async function reorderOwnedPlaylist(params: {
    playlistId: string;
    stationId: string;
    itemIds: string[];
}) {
    await validateCompletePlaylistOrder(params.playlistId, params.itemIds);
    await applyPlaylistItemOrder(params.playlistId, params.itemIds);
    await refillIfActive(params.stationId);
}
