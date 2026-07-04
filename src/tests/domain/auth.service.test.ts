import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ApiError } from '../../http/errors/ApiError';
import { prismaMock } from '../testUtils/prismaMock';

vi.mock('../../lib/prisma', () => ({ prisma: prismaMock }));

vi.mock('../../domain/auth/password.service', () => ({
    hashPassword: vi.fn(async () => 'HASHED'),
    verifyPassword: vi.fn(async () => true),
}));

vi.mock('../../domain/auth/token.service', () => ({
    signAccessToken: vi.fn(() => 'ACCESS'),
    signRefreshToken: vi.fn(() => 'REFRESH'),
}));

import { registerUser, loginUser } from '../../domain/auth/auth.service';
import { USER_ROLE_PERMISSIONS } from '../../domain/auth/permissions';
import {
    hashPassword,
    verifyPassword,
} from '../../domain/auth/password.service';
import {
    signAccessToken,
    signRefreshToken,
} from '../../domain/auth/token.service';

function mockAuthProfile(overrides: Record<string, unknown> = {}) {
    const now = new Date('2026-07-03T00:00:00.000Z');
    (prismaMock.user.findUnique as any).mockResolvedValueOnce({
        id: 'u1',
        email: 'bob@example.com',
        displayName: 'Bob',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        isBanned: false,
        ...overrides,
    });
    (prismaMock.roleAssignment.findMany as any).mockResolvedValue([
        { role: { key: 'user' } },
    ]);
    (prismaMock.permission.findMany as any).mockResolvedValue([
        { key: 'stations.read' },
    ]);
}

describe('domain/auth/auth.service', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('registerUser', () => {
        it('creates user with hashed password, ensures and assigns default user role, returns tokens', async () => {
            (prismaMock.user.create as any).mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                displayName: 'Bob',
                password: 'HASHED',
            });
            (prismaMock.permission.createMany as any).mockResolvedValue({ count: USER_ROLE_PERMISSIONS.length });
            (prismaMock.role.upsert as any).mockResolvedValue({
                id: 'r-user',
                key: 'user',
            });
            (prismaMock.permission.findMany as any)
                .mockResolvedValueOnce(
                    USER_ROLE_PERMISSIONS.map((key, index) => ({
                        id: `perm-${index}`,
                        key,
                    })),
                );
            (prismaMock.rolePermission.createMany as any).mockResolvedValue({ count: USER_ROLE_PERMISSIONS.length });
            mockAuthProfile();

            const out = await registerUser({
                email: 'bob@example.com',
                displayName: 'Bob',
                password: 'secret',
            });

            expect(hashPassword).toHaveBeenCalledWith('secret');
            expect(prismaMock.user.create).toHaveBeenCalledWith({
                data: {
                    email: 'bob@example.com',
                    displayName: 'Bob',
                    password: 'HASHED',
                },
            });

            expect(prismaMock.permission.createMany).toHaveBeenCalled();
            expect(prismaMock.role.upsert).toHaveBeenCalledWith({
                where: { key: 'user' },
                update: {
                    name: 'User',
                    description: 'Default role for newly registered users.',
                    isSystem: true,
                },
                create: {
                    key: 'user',
                    name: 'User',
                    description: 'Default role for newly registered users.',
                    isSystem: true,
                },
            });
            expect(prismaMock.rolePermission.createMany).toHaveBeenCalled();
            expect(prismaMock.roleAssignment.upsert).toHaveBeenCalledWith({
                where: { userId_roleId: { userId: 'u1', roleId: 'r-user' } },
                update: {},
                create: { userId: 'u1', roleId: 'r-user' },
            });

            expect(signAccessToken).toHaveBeenCalledWith({ sub: 'u1' });
            expect(signRefreshToken).toHaveBeenCalledWith({ sub: 'u1' });

            expect(out).toEqual({
                user: {
                    id: 'u1',
                    email: 'bob@example.com',
                    displayName: 'Bob',
                    createdAt: new Date('2026-07-03T00:00:00.000Z'),
                    updatedAt: new Date('2026-07-03T00:00:00.000Z'),
                    deletedAt: null,
                    isBanned: false,
                    roles: ['user'],
                    permissions: ['stations.read'],
                },
                token: 'ACCESS',
                refreshToken: 'REFRESH',
            });
        });

        it('creates and assigns default role even if seed has not run yet', async () => {
            (prismaMock.user.create as any).mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                password: 'HASHED',
            });
            (prismaMock.role.upsert as any).mockResolvedValue({
                id: 'r-user',
                key: 'user',
            });
            (prismaMock.permission.findMany as any).mockResolvedValueOnce([
                { id: 'perm-runtime', key: 'runtime.read' },
            ]);
            mockAuthProfile({ displayName: null });

            await registerUser({ email: 'bob@example.com', password: 'secret' });

            expect(prismaMock.role.upsert).toHaveBeenCalled();
            expect(prismaMock.roleAssignment.upsert).toHaveBeenCalledWith({
                where: { userId_roleId: { userId: 'u1', roleId: 'r-user' } },
                update: {},
                create: { userId: 'u1', roleId: 'r-user' },
            });
        });
    });

    describe('loginUser', () => {
        it('throws 401 INVALID_CREDENTIALS if user not found', async () => {
            (prismaMock.user.findUnique as any).mockResolvedValue(null);

            await expect(
                loginUser({ email: 'bob@example.com', password: 'x' }),
            ).rejects.toMatchObject({
                name: 'ApiError',
                status: 401,
                code: 'INVALID_CREDENTIALS',
            } satisfies Partial<ApiError>);
        });

        it('throws 401 INVALID_CREDENTIALS if deleted', async () => {
            (prismaMock.user.findUnique as any).mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                password: 'HASH',
                deletedAt: new Date(),
                isBanned: false,
                createdAt: new Date(),
                updatedAt: new Date(),
            });

            await expect(
                loginUser({ email: 'bob@example.com', password: 'x' }),
            ).rejects.toMatchObject({
                name: 'ApiError',
                status: 401,
                code: 'INVALID_CREDENTIALS',
            });
        });

        it('throws 403 BANNED if banned', async () => {
            (prismaMock.user.findUnique as any).mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                password: 'HASH',
                deletedAt: null,
                isBanned: true,
                createdAt: new Date(),
                updatedAt: new Date(),
            });

            await expect(
                loginUser({ email: 'bob@example.com', password: 'x' }),
            ).rejects.toMatchObject({
                name: 'ApiError',
                status: 403,
                code: 'BANNED',
            });
        });

        it('throws 401 INVALID_CREDENTIALS if password mismatch', async () => {
            (prismaMock.user.findUnique as any).mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                password: 'HASH',
                deletedAt: null,
                isBanned: false,
                createdAt: new Date(),
                updatedAt: new Date(),
            });
            (verifyPassword as any).mockResolvedValue(false);

            await expect(
                loginUser({ email: 'bob@example.com', password: 'wrong' }),
            ).rejects.toMatchObject({
                name: 'ApiError',
                status: 401,
                code: 'INVALID_CREDENTIALS',
            });
        });

        it('returns tokens on success', async () => {
            (prismaMock.user.findUnique as any)
                .mockResolvedValueOnce({
                    id: 'u1',
                    email: 'bob@example.com',
                    password: 'HASH',
                    deletedAt: null,
                    isBanned: false,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                });
            mockAuthProfile();
            (verifyPassword as any).mockResolvedValue(true);

            const out = await loginUser({ email: 'bob@example.com', password: 'ok' });

            expect(verifyPassword).toHaveBeenCalledWith('HASH', 'ok');
            expect(out.token).toBe('ACCESS');
            expect(out.refreshToken).toBe('REFRESH');
            expect(signAccessToken).toHaveBeenCalledWith({ sub: 'u1' });
            expect(signRefreshToken).toHaveBeenCalledWith({ sub: 'u1' });
        });
    });
});
