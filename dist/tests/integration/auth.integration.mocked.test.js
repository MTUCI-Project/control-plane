"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const supertest_1 = __importDefault(require("supertest"));
const prismaMock_1 = require("../testUtils/prismaMock");
vitest_1.vi.mock('../../lib/prisma', () => ({ prisma: prismaMock_1.prismaMock }));
vitest_1.vi.mock('../../domain/auth/password.service', () => ({
    hashPassword: vitest_1.vi.fn(async () => 'HASHED'),
    verifyPassword: vitest_1.vi.fn(async () => true),
}));
vitest_1.vi.mock('../../domain/auth/token.service', () => ({
    signAccessToken: vitest_1.vi.fn(() => 'ACCESS'),
    signRefreshToken: vitest_1.vi.fn(() => 'REFRESH'),
    verifyAccessToken: vitest_1.vi.fn(() => ({ sub: 'u1' })),
    verifyRefreshToken: vitest_1.vi.fn(() => ({ sub: 'u1' })),
}));
vitest_1.vi.mock('../../domain/users/user.service', () => ({
    getUserSelf: vitest_1.vi.fn(async () => ({
        id: 'u1',
        email: 'bob@example.com',
        displayName: 'Bob',
        createdAt: new Date(),
        updatedAt: new Date(),
        isBanned: false,
        deletedAt: null,
    })),
    getUserRoleKeys: vitest_1.vi.fn(async () => ['user']),
    getUserPublicById: vitest_1.vi.fn(async () => ({
        id: 'u2',
        displayName: 'Someone',
        createdAt: new Date(),
    })),
}));
const app_1 = require("../../app");
(0, vitest_1.describe)('auth endpoints (integration, mocked prisma)', () => {
    const app = (0, app_1.createApp)();
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
    });
    (0, vitest_1.it)('POST /auth/register -> 201 + AuthResponseDTO + sets cookies', async () => {
        prismaMock_1.prismaMock.user.create.mockResolvedValue({
            id: 'u1',
            email: 'bob@example.com',
            displayName: 'Bob',
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            isBanned: false,
        });
        prismaMock_1.prismaMock.role.findUnique.mockResolvedValue({
            id: 'r-user',
            key: 'user',
        });
        const res = await (0, supertest_1.default)(app)
            .post('/auth/register')
            .send({
            email: 'bob@example.com',
            displayName: 'Bob',
            password: 'secret123',
        })
            .expect(201);
        (0, vitest_1.expect)(res.body.user).toBeTruthy();
        (0, vitest_1.expect)(res.body.user.id).toBe('u1');
        (0, vitest_1.expect)(Array.isArray(res.body.user.roles)).toBe(true);
        (0, vitest_1.expect)(Array.isArray(res.body.user.permissions)).toBe(true);
        const setCookie = (Array.isArray(res.headers['set-cookie'])
            ? res.headers['set-cookie']
            : res.headers['set-cookie']
                ? [String(res.headers['set-cookie'])]
                : []);
        (0, vitest_1.expect)(setCookie?.some((c) => c.startsWith('accessToken='))).toBe(true);
        (0, vitest_1.expect)(setCookie?.some((c) => c.startsWith('refreshToken='))).toBe(true);
    });
    (0, vitest_1.it)('POST /auth/login -> 401 INVALID_CREDENTIALS when user not found', async () => {
        prismaMock_1.prismaMock.user.findUnique.mockResolvedValue(null);
        const res = await (0, supertest_1.default)(app)
            .post('/auth/login')
            .send({ email: 'bob@example.com', password: 'password123' })
            .expect(401);
        (0, vitest_1.expect)(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });
    (0, vitest_1.it)('POST /auth/login -> 200 + sets cookies on success', async () => {
        prismaMock_1.prismaMock.user.findUnique.mockResolvedValue({
            id: 'u1',
            email: 'bob@example.com',
            displayName: 'Bob',
            password: 'HASHED',
            deletedAt: null,
            isBanned: false,
            createdAt: new Date(),
            updatedAt: new Date(),
        });
        const res = await (0, supertest_1.default)(app)
            .post('/auth/login')
            .send({ email: 'bob@example.com', password: 'password123' })
            .expect(200);
        (0, vitest_1.expect)(res.body.user.id).toBe('u1');
        const setCookie = (Array.isArray(res.headers['set-cookie'])
            ? res.headers['set-cookie']
            : res.headers['set-cookie']
                ? [String(res.headers['set-cookie'])]
                : []);
        (0, vitest_1.expect)(setCookie?.some((c) => c.startsWith('accessToken='))).toBe(true);
        (0, vitest_1.expect)(setCookie?.some((c) => c.startsWith('refreshToken='))).toBe(true);
    });
    (0, vitest_1.it)('POST /auth/login -> 400 VALIDATION_ERROR for bad body (tsoa/zod)', async () => {
        const res = await (0, supertest_1.default)(app)
            .post('/auth/login')
            .send({ email: 123, password: null })
            .expect(400);
        (0, vitest_1.expect)(res.body.error.code).toBe('VALIDATION_ERROR');
    });
});
