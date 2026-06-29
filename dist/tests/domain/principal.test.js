"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const prismaMock_1 = require("../testUtils/prismaMock");
vitest_1.vi.mock('../../lib/prisma', () => ({ prisma: prismaMock_1.prismaMock }));
const principal_1 = require("../../domain/auth/principal");
(0, vitest_1.describe)('domain/auth/principal.getPrincipalPermissions', () => {
    (0, vitest_1.beforeEach)(() => vitest_1.vi.clearAllMocks());
    (0, vitest_1.it)('returns [] for undefined principal', async () => {
        await (0, vitest_1.expect)((0, principal_1.getPrincipalPermissions)(undefined)).resolves.toEqual([]);
        (0, vitest_1.expect)(prismaMock_1.prismaMock.permission.findMany).not.toHaveBeenCalled();
    });
    (0, vitest_1.it)('returns [] for principal without id', async () => {
        await (0, vitest_1.expect)((0, principal_1.getPrincipalPermissions)({})).resolves.toEqual([]);
        (0, vitest_1.expect)(prismaMock_1.prismaMock.permission.findMany).not.toHaveBeenCalled();
    });
    (0, vitest_1.it)('returns cached permissions if present', async () => {
        const p = { id: 'u1', permissions: ['a', 'b'] };
        await (0, vitest_1.expect)((0, principal_1.getPrincipalPermissions)(p)).resolves.toEqual(['a', 'b']);
        (0, vitest_1.expect)(prismaMock_1.prismaMock.permission.findMany).not.toHaveBeenCalled();
    });
    (0, vitest_1.it)('loads permissions from DB and de-dupes', async () => {
        prismaMock_1.prismaMock.permission.findMany.mockResolvedValue([
            { key: 'x' },
            { key: 'x' },
            { key: 'y' },
        ]);
        const p = { id: 'u1' };
        const perms = await (0, principal_1.getPrincipalPermissions)(p);
        (0, vitest_1.expect)(prismaMock_1.prismaMock.permission.findMany).toHaveBeenCalledOnce();
        (0, vitest_1.expect)(perms.sort()).toEqual(['x', 'y']);
    });
});
