import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { prismaMock } from '../testUtils/prismaMock';


vi.mock('@prisma/client', () => ({
    Prisma: {
        PrismaClientKnownRequestError: class PrismaClientKnownRequestError extends Error {
            code: string;
            clientVersion: string;
            meta?: unknown;
            constructor(message: string, args: { code: string; clientVersion: string; meta?: unknown }) {
                super(message);
                this.code = args.code;
                this.clientVersion = args.clientVersion;
                this.meta = args.meta;
            }
        },
    },
}));
vi.mock('../../lib/prisma', () => ({ prisma: prismaMock }));
vi.mock('../../lib/redis', () => ({ redis: { xrevrange: vi.fn() } }));

vi.mock('../../domain/auth/password.service', () => ({
    hashPassword: vi.fn(async () => 'HASHED'),
    verifyPassword: vi.fn(async () => true),
}));

vi.mock('../../domain/auth/token.service', () => ({
    signAccessToken: vi.fn(() => 'ACCESS'),
    signRefreshToken: vi.fn(() => 'REFRESH'),
    verifyAccessToken: vi.fn(() => ({ sub: 'u1' })),
    verifyRefreshToken: vi.fn(() => ({ sub: 'u1' })),
}));

vi.mock('../../domain/users/user.service', () => ({
    getUserSelf: vi.fn(async () => ({
        id: 'u1',
        email: 'bob@example.com',
        displayName: 'Bob',
        createdAt: new Date(),
        updatedAt: new Date(),
        isBanned: false,
        deletedAt: null,
    })),
    getUserAuthProfile: vi.fn(async () => ({
        id: 'u1',
        email: 'bob@example.com',
        displayName: 'Bob',
        createdAt: new Date(),
        updatedAt: new Date(),
        isBanned: false,
        deletedAt: null,
        roles: ['user'],
        permissions: ['stations.read'],
    })),
    getUserRoleKeys: vi.fn(async () => ['user']),
    getUserPublicById: vi.fn(async () => ({
        id: 'u2',
        displayName: 'Someone',
        createdAt: new Date(),
    })),
}));

import { createApp } from '../../app';

describe('auth endpoints (integration, mocked prisma)', () => {
    const app = createApp();

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('POST /auth/register -> 201 + AuthResponseDTO + sets cookies', async () => {
        (prismaMock.user.create as any).mockResolvedValue({
            id: 'u1',
            email: 'bob@example.com',
            displayName: 'Bob',
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            isBanned: false,
        });
        (prismaMock.permission.createMany as any).mockResolvedValue({ count: 1 });
        (prismaMock.role.upsert as any).mockResolvedValue({
            id: 'r-user',
            key: 'user',
        });
        (prismaMock.permission.findMany as any).mockResolvedValue([
            { id: 'perm-stations-read', key: 'stations.read' },
        ]);
        (prismaMock.rolePermission.createMany as any).mockResolvedValue({ count: 1 });

        const res = await request(app)
            .post('/auth/register')
            .send({
                email: 'bob@example.com',
                displayName: 'Bob',
                password: 'secret123',
            })
            .expect(201);

        expect(res.body.user).toBeTruthy();
        expect(res.body.user.id).toBe('u1');
        expect(Array.isArray(res.body.user.roles)).toBe(true);
        expect(Array.isArray(res.body.user.permissions)).toBe(true);

        const setCookie = (
            Array.isArray(res.headers['set-cookie'])
                ? res.headers['set-cookie']
                : res.headers['set-cookie']
                  ? [String(res.headers['set-cookie'])]
                  : []
        ) as string[];
        expect(setCookie?.some((c) => c.startsWith('accessToken='))).toBe(true);
        expect(setCookie?.some((c) => c.startsWith('refreshToken='))).toBe(
            true,
        );
    });

    it('POST /auth/login -> 401 INVALID_CREDENTIALS when user not found', async () => {
        (prismaMock.user.findUnique as any).mockResolvedValue(null);

        const res = await request(app)
            .post('/auth/login')
            .send({ email: 'bob@example.com', password: 'password123' })
            .expect(401);

        expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('POST /auth/login -> 200 + sets cookies on success', async () => {
        (prismaMock.user.findUnique as any).mockResolvedValue({
            id: 'u1',
            email: 'bob@example.com',
            displayName: 'Bob',
            password: 'HASHED',
            deletedAt: null,
            isBanned: false,
            createdAt: new Date(),
            updatedAt: new Date(),
        });

        const res = await request(app)
            .post('/auth/login')
            .send({ email: 'bob@example.com', password: 'password123' })
            .expect(200);

        expect(res.body.user.id).toBe('u1');

        const setCookie = (
            Array.isArray(res.headers['set-cookie'])
                ? res.headers['set-cookie']
                : res.headers['set-cookie']
                  ? [String(res.headers['set-cookie'])]
                  : []
        ) as string[];
        expect(setCookie?.some((c) => c.startsWith('accessToken='))).toBe(true);
        expect(setCookie?.some((c) => c.startsWith('refreshToken='))).toBe(
            true,
        );
    });

    it('POST /auth/login -> 400 VALIDATION_ERROR for bad body (tsoa/zod)', async () => {
        const res = await request(app)
            .post('/auth/login')
            .send({ email: 123, password: null })
            .expect(400);

        expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
});
