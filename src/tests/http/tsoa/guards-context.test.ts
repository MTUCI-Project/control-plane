import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
    prismaMock: {
        user: { findUnique: vi.fn() },
        permission: { findMany: vi.fn() },
    },
}));

vi.mock('../../../lib/prisma', () => ({ prisma: prismaMock }));

import { requireCurrentUser } from '../../../http/tsoa/context';
import { requireNotBanned, requirePermissions } from '../../../http/tsoa/guards';

describe('http/tsoa guards and context', () => {
    beforeEach(() => vi.clearAllMocks());

    it('loads the current user into request context', async () => {
        prismaMock.user.findUnique.mockResolvedValue({ id: 'u1', deletedAt: null });
        const req = { user: { id: 'u1' } } as any;

        await expect(requireCurrentUser(req)).resolves.toEqual({ id: 'u1', deletedAt: null });
        expect(req.currentUser).toEqual({ id: 'u1', deletedAt: null });
    });

    it('rejects banned users and missing permissions', async () => {
        expect(() => requireNotBanned({ isBanned: true })).toThrow(/User is banned/);

        prismaMock.permission.findMany.mockResolvedValue([{ key: 'stations.read' }]);
        await expect(
            requirePermissions({ id: 'u1' }, ['stations.read', 'stations.update']),
        ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
});
