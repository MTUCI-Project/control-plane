"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const r = vitest_1.vi.hoisted(() => {
    return {
        set: vitest_1.vi.fn(),
        get: vitest_1.vi.fn(),
    };
});
vitest_1.vi.mock('../../lib/redis', () => ({
    redis: {
        set: r.set,
        get: r.get,
    },
}));
const tokenBlacklist_service_1 = require("../../domain/auth/tokenBlacklist.service");
(0, vitest_1.describe)('tokenBlacklist.service', () => {
    const fixedNowMs = 1_700_000_000_000; // 1700000000 sec
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        vitest_1.vi.spyOn(Date, 'now').mockReturnValue(fixedNowMs);
    });
    (0, vitest_1.afterEach)(() => {
        vitest_1.vi.restoreAllMocks();
    });
    (0, vitest_1.it)('blacklistKey builds key', () => {
        (0, vitest_1.expect)((0, tokenBlacklist_service_1.blacklistKey)('access', 'j1')).toBe('bl:access:j1');
        (0, vitest_1.expect)((0, tokenBlacklist_service_1.blacklistKey)('refresh', 'j2')).toBe('bl:refresh:j2');
    });
    (0, vitest_1.it)('revokeToken: does nothing if ttl <= 0', async () => {
        await (0, tokenBlacklist_service_1.revokeToken)({ kind: 'access', jti: 'j1', exp: 1_700_000_000 });
        (0, vitest_1.expect)(r.set).not.toHaveBeenCalled();
        await (0, tokenBlacklist_service_1.revokeToken)({ kind: 'refresh', jti: 'j2', exp: 1_699_999_999 });
        (0, vitest_1.expect)(r.set).not.toHaveBeenCalled();
    });
    (0, vitest_1.it)('revokeToken: sets key with EX ttl when ttl > 0', async () => {
        await (0, tokenBlacklist_service_1.revokeToken)({ kind: 'access', jti: 'j3', exp: 1_700_000_012 });
        (0, vitest_1.expect)(r.set).toHaveBeenCalledTimes(1);
        (0, vitest_1.expect)(r.set).toHaveBeenCalledWith('bl:access:j3', '1', 'EX', 12);
    });
    (0, vitest_1.it)('isTokenRevoked: returns true when value is "1"', async () => {
        r.get.mockResolvedValue('1');
        await (0, vitest_1.expect)((0, tokenBlacklist_service_1.isTokenRevoked)({ kind: 'access', jti: 'j1' })).resolves.toBe(true);
        (0, vitest_1.expect)(r.get).toHaveBeenCalledWith('bl:access:j1');
    });
    (0, vitest_1.it)('isTokenRevoked: returns false when value is null/other', async () => {
        r.get.mockResolvedValue(null);
        await (0, vitest_1.expect)((0, tokenBlacklist_service_1.isTokenRevoked)({ kind: 'refresh', jti: 'j9' })).resolves.toBe(false);
        r.get.mockResolvedValue('0');
        await (0, vitest_1.expect)((0, tokenBlacklist_service_1.isTokenRevoked)({ kind: 'refresh', jti: 'j9' })).resolves.toBe(false);
    });
});
