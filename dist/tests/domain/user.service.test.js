"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const prismaMock_1 = require("../testUtils/prismaMock");
const permissions_1 = require("../../domain/auth/permissions");
vitest_1.vi.mock('../../lib/prisma', () => ({ prisma: prismaMock_1.prismaMock }));
const user_service_1 = require("../../domain/users/user.service");
(0, vitest_1.describe)('domain/users/user.service', () => {
    (0, vitest_1.beforeEach)(() => vitest_1.vi.clearAllMocks());
    (0, vitest_1.describe)('getUserPublicById', () => {
        (0, vitest_1.it)('returns null if user not found', async () => {
            prismaMock_1.prismaMock.user.findUnique.mockResolvedValue(null);
            const out = await (0, user_service_1.getUserPublicById)({
                userId: 'u1',
                principal: undefined,
            });
            (0, vitest_1.expect)(out).toBeNull();
        });
        (0, vitest_1.it)('returns user if not deleted (no permission lookup)', async () => {
            prismaMock_1.prismaMock.user.findUnique.mockResolvedValue({
                id: 'u1',
                displayName: 'Bob',
                createdAt: new Date(),
                deletedAt: null,
            });
            const out = await (0, user_service_1.getUserPublicById)({
                userId: 'u1',
                principal: undefined,
            });
            (0, vitest_1.expect)(out).toMatchObject({ id: 'u1', displayName: 'Bob' });
            (0, vitest_1.expect)(prismaMock_1.prismaMock.permission.findMany).not.toHaveBeenCalled();
        });
        (0, vitest_1.it)('hides deleted user if principal lacks USERS_READ_DELETED', async () => {
            prismaMock_1.prismaMock.user.findUnique.mockResolvedValue({
                id: 'u1',
                displayName: 'Bob',
                createdAt: new Date(),
                deletedAt: new Date(),
            });
            prismaMock_1.prismaMock.permission.findMany.mockResolvedValue([
                { key: permissions_1.Permission.USERS_READ },
            ]);
            const out = await (0, user_service_1.getUserPublicById)({
                userId: 'u1',
                principal: { id: 'viewer' },
            });
            (0, vitest_1.expect)(prismaMock_1.prismaMock.permission.findMany).toHaveBeenCalledOnce();
            (0, vitest_1.expect)(out).toBeNull();
        });
        (0, vitest_1.it)('returns deleted user if principal has USERS_READ_DELETED', async () => {
            prismaMock_1.prismaMock.user.findUnique.mockResolvedValue({
                id: 'u1',
                displayName: 'Bob',
                createdAt: new Date(),
                deletedAt: new Date(),
            });
            prismaMock_1.prismaMock.permission.findMany.mockResolvedValue([
                { key: permissions_1.Permission.USERS_READ_DELETED },
            ]);
            const out = await (0, user_service_1.getUserPublicById)({
                userId: 'u1',
                principal: { id: 'viewer' },
            });
            (0, vitest_1.expect)(out).not.toBeNull();
            (0, vitest_1.expect)(out.id).toBe('u1');
        });
    });
    (0, vitest_1.describe)('getUserSelf', () => {
        (0, vitest_1.it)('returns null if not found', async () => {
            prismaMock_1.prismaMock.user.findUnique.mockResolvedValue(null);
            await (0, vitest_1.expect)((0, user_service_1.getUserSelf)('u1')).resolves.toBeNull();
        });
        (0, vitest_1.it)('returns null if deleted', async () => {
            prismaMock_1.prismaMock.user.findUnique.mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                displayName: 'Bob',
                createdAt: new Date(),
                updatedAt: new Date(),
                isBanned: false,
                deletedAt: new Date(),
            });
            await (0, vitest_1.expect)((0, user_service_1.getUserSelf)('u1')).resolves.toBeNull();
        });
        (0, vitest_1.it)('returns user if active', async () => {
            prismaMock_1.prismaMock.user.findUnique.mockResolvedValue({
                id: 'u1',
                email: 'bob@example.com',
                displayName: 'Bob',
                createdAt: new Date(),
                updatedAt: new Date(),
                isBanned: false,
                deletedAt: null,
            });
            const out = await (0, user_service_1.getUserSelf)('u1');
            (0, vitest_1.expect)(out).toMatchObject({ id: 'u1', email: 'bob@example.com' });
        });
    });
    (0, vitest_1.describe)('getUserRoleKeys', () => {
        (0, vitest_1.it)('maps role keys', async () => {
            prismaMock_1.prismaMock.roleAssignment.findMany.mockResolvedValue([
                { role: { key: 'admin', name: 'Admin' } },
                { role: { key: 'user', name: 'User' } },
            ]);
            const out = await (0, user_service_1.getUserRoleKeys)('u1');
            (0, vitest_1.expect)(out).toEqual(['admin', 'user']);
        });
    });
});
