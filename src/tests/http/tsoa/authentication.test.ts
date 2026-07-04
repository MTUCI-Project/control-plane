import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, verifyAccessTokenMock } = vi.hoisted(() => ({
    prismaMock: {
        user: { findUnique: vi.fn() },
        permission: { findMany: vi.fn() },
    },
    verifyAccessTokenMock: vi.fn(),
}));

vi.mock('../../../lib/prisma', () => ({ prisma: prismaMock }));
vi.mock('../../../domain/auth/token.service', () => ({
    verifyAccessToken: verifyAccessTokenMock,
}));

import { expressAuthentication } from '../../../http/tsoa/authentication';

describe('http/tsoa/authentication', () => {
    beforeEach(() => vi.clearAllMocks());

    it('returns undefined for optional auth without token', async () => {
        await expect(
            expressAuthentication({ headers: {}, cookies: {} } as any, 'optionalCookieAuth'),
        ).resolves.toBeUndefined();
    });

    it('loads cookie auth principal and permissions when scopes require them', async () => {
        verifyAccessTokenMock.mockResolvedValue({ sub: 'u1', jti: 'j1', exp: 999 });
        prismaMock.user.findUnique.mockResolvedValue({ id: 'u1', deletedAt: null });
        prismaMock.permission.findMany.mockResolvedValue([{ key: 'stations.read' }]);

        const principal = await expressAuthentication(
            { headers: {}, cookies: { accessToken: 'token' } } as any,
            'cookieAuth',
            ['stations.read'],
        );

        expect(principal).toEqual({ id: 'u1', permissions: ['stations.read'] });
    });
});
