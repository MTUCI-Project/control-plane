"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const prismaMock_1 = require("../testUtils/prismaMock");
vitest_1.vi.mock('../../lib/prisma', () => ({ prisma: prismaMock_1.prismaMock }));
vitest_1.vi.mock('../../domain/auth/password.service', () => ({
    hashPassword: vitest_1.vi.fn(async () => 'HASHED'),
    verifyPassword: vitest_1.vi.fn(async () => true),
}));
vitest_1.vi.mock('../../domain/auth/token.service', () => ({
    signAccessToken: vitest_1.vi.fn(() => 'ACCESS'),
    signRefreshToken: vitest_1.vi.fn(() => 'REFRESH'),
}));
const auth_service_1 = require("../../domain/auth/auth.service");
const password_service_1 = require("../../domain/auth/password.service");
const token_service_1 = require("../../domain/auth/token.service");
(0, vitest_1.describe)('domain/auth/auth.service', () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
    });
    (0, vitest_1.describe)('registerUser', () => {
        (0, vitest_1.it)('creates user with hashed password, assigns default role if exists, returns tokens', async () => {
            prismaMock_1.prismaMock.user.create.mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                displayName: 'Bob',
                password: 'HASHED',
            });
            prismaMock_1.prismaMock.role.findUnique.mockResolvedValue({
                id: 'r-user',
                key: 'user',
            });
            const out = await (0, auth_service_1.registerUser)({
                email: 'bob@example.com',
                displayName: 'Bob',
                password: 'secret',
            });
            (0, vitest_1.expect)(password_service_1.hashPassword).toHaveBeenCalledWith('secret');
            (0, vitest_1.expect)(prismaMock_1.prismaMock.user.create).toHaveBeenCalledWith({
                data: {
                    email: 'bob@example.com',
                    displayName: 'Bob',
                    password: 'HASHED',
                },
            });
            (0, vitest_1.expect)(prismaMock_1.prismaMock.role.findUnique).toHaveBeenCalledWith({
                where: { key: 'user' },
            });
            (0, vitest_1.expect)(prismaMock_1.prismaMock.roleAssignment.upsert).toHaveBeenCalledWith({
                where: { userId_roleId: { userId: 'u1', roleId: 'r-user' } },
                update: {},
                create: { userId: 'u1', roleId: 'r-user' },
            });
            (0, vitest_1.expect)(token_service_1.signAccessToken).toHaveBeenCalledWith({ sub: 'u1' });
            (0, vitest_1.expect)(token_service_1.signRefreshToken).toHaveBeenCalledWith({ sub: 'u1' });
            (0, vitest_1.expect)(out).toEqual({
                user: {
                    id: 'u1',
                    email: 'bob@example.com',
                    displayName: 'Bob',
                    password: 'HASHED',
                },
                token: 'ACCESS',
                refreshToken: 'REFRESH',
            });
        });
        (0, vitest_1.it)('skips default role assignment if role "user" does not exist', async () => {
            prismaMock_1.prismaMock.user.create.mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                password: 'HASHED',
            });
            prismaMock_1.prismaMock.role.findUnique.mockResolvedValue(null);
            await (0, auth_service_1.registerUser)({ email: 'bob@example.com', password: 'secret' });
            (0, vitest_1.expect)(prismaMock_1.prismaMock.roleAssignment.upsert).not.toHaveBeenCalled();
        });
    });
    (0, vitest_1.describe)('loginUser', () => {
        (0, vitest_1.it)('throws 401 INVALID_CREDENTIALS if user not found', async () => {
            prismaMock_1.prismaMock.user.findUnique.mockResolvedValue(null);
            await (0, vitest_1.expect)((0, auth_service_1.loginUser)({ email: 'bob@example.com', password: 'x' })).rejects.toMatchObject({
                name: 'ApiError',
                status: 401,
                code: 'INVALID_CREDENTIALS',
            });
        });
        (0, vitest_1.it)('throws 401 INVALID_CREDENTIALS if deleted', async () => {
            prismaMock_1.prismaMock.user.findUnique.mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                password: 'HASH',
                deletedAt: new Date(),
                isBanned: false,
                createdAt: new Date(),
                updatedAt: new Date(),
            });
            await (0, vitest_1.expect)((0, auth_service_1.loginUser)({ email: 'bob@example.com', password: 'x' })).rejects.toMatchObject({
                name: 'ApiError',
                status: 401,
                code: 'INVALID_CREDENTIALS',
            });
        });
        (0, vitest_1.it)('throws 403 BANNED if banned', async () => {
            prismaMock_1.prismaMock.user.findUnique.mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                password: 'HASH',
                deletedAt: null,
                isBanned: true,
                createdAt: new Date(),
                updatedAt: new Date(),
            });
            await (0, vitest_1.expect)((0, auth_service_1.loginUser)({ email: 'bob@example.com', password: 'x' })).rejects.toMatchObject({
                name: 'ApiError',
                status: 403,
                code: 'BANNED',
            });
        });
        (0, vitest_1.it)('throws 401 INVALID_CREDENTIALS if password mismatch', async () => {
            prismaMock_1.prismaMock.user.findUnique.mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                password: 'HASH',
                deletedAt: null,
                isBanned: false,
                createdAt: new Date(),
                updatedAt: new Date(),
            });
            password_service_1.verifyPassword.mockResolvedValue(false);
            await (0, vitest_1.expect)((0, auth_service_1.loginUser)({ email: 'bob@example.com', password: 'wrong' })).rejects.toMatchObject({
                name: 'ApiError',
                status: 401,
                code: 'INVALID_CREDENTIALS',
            });
        });
        (0, vitest_1.it)('returns tokens on success', async () => {
            prismaMock_1.prismaMock.user.findUnique.mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                password: 'HASH',
                deletedAt: null,
                isBanned: false,
                createdAt: new Date(),
                updatedAt: new Date(),
            });
            password_service_1.verifyPassword.mockResolvedValue(true);
            const out = await (0, auth_service_1.loginUser)({ email: 'bob@example.com', password: 'ok' });
            (0, vitest_1.expect)(password_service_1.verifyPassword).toHaveBeenCalledWith('HASH', 'ok');
            (0, vitest_1.expect)(out.token).toBe('ACCESS');
            (0, vitest_1.expect)(out.refreshToken).toBe('REFRESH');
            (0, vitest_1.expect)(token_service_1.signAccessToken).toHaveBeenCalledWith({ sub: 'u1' });
            (0, vitest_1.expect)(token_service_1.signRefreshToken).toHaveBeenCalledWith({ sub: 'u1' });
        });
    });
});
