import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
    prismaMock: {
        playlistItem: {
            findMany: vi.fn(),
            update: vi.fn((args) => ({ op: 'update', args })),
        },
        $transaction: vi.fn(async (ops) => ops),
    },
}));

vi.mock('../../lib/prisma', () => ({ prisma: prismaMock }));
vi.mock('../../domain/radio/playback.service', () => ({ refillIfActive: vi.fn() }));

import {
    applyPlaylistItemOrder,
    shuffleIds,
    validateCompletePlaylistOrder,
} from '../../domain/radio/playlistOrder.service';

describe('domain/radio/playlistOrder.service', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('validates that reorder body contains every playlist item once', async () => {
        prismaMock.playlistItem.findMany.mockResolvedValue([
            { id: 'a' },
            { id: 'b' },
            { id: 'c' },
        ]);

        await expect(
            validateCompletePlaylistOrder('p1', ['a', 'b', 'c']),
        ).resolves.toBeUndefined();

        await expect(
            validateCompletePlaylistOrder('p1', ['a', 'b', 'b']),
        ).rejects.toMatchObject({ code: 'INVALID_ITEM_ORDER' });
    });

    it('uses two-phase positions to avoid unique constraint conflicts while reordering', async () => {
        await applyPlaylistItemOrder('p1', ['a', 'b']);

        expect(prismaMock.$transaction).toHaveBeenCalledWith([
            { op: 'update', args: { where: { id: 'a' }, data: { position: -1 } } },
            { op: 'update', args: { where: { id: 'b' }, data: { position: -2 } } },
            { op: 'update', args: { where: { id: 'a' }, data: { position: 1 } } },
            { op: 'update', args: { where: { id: 'b' }, data: { position: 2 } } },
        ]);
    });

    it('shuffles without losing or duplicating ids', () => {
        const input = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
        const shuffled = shuffleIds(input);

        expect(shuffled).toHaveLength(input.length);
        expect(shuffled.map((item) => item.id).sort()).toEqual(['a', 'b', 'c', 'd']);
        expect(shuffled).not.toBe(input);
    });
});
