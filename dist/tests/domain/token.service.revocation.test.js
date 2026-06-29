"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const h = vitest_1.vi.hoisted(() => {
    return {
        isTokenRevoked: vitest_1.vi.fn(),
    };
});
vitest_1.vi.mock('../../domain/auth/tokenBlacklist.service', () => ({
    isTokenRevoked: h.isTokenRevoked,
}));
vitest_1.vi.mock('../../config/env', () => ({
    env: {
        JWT_SECRET: 's1',
        JWT_REFRESH_SECRET: 's2',
        JWT_EXPIRES_IN: 60,
        JWT_REFRESH_EXPIRES_IN: 3600,
    },
}));
const token_service_1 = require("../../domain/auth/token.service");
(0, vitest_1.describe)('token.service (revocation/branches)', () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.restoreAllMocks();
        vitest_1.vi.clearAllMocks();
    });
    (0, vitest_1.it)('verifyAccessToken throws if payload has no jti/exp', async () => {
        vitest_1.vi.spyOn(jsonwebtoken_1.default, 'verify').mockReturnValue({ sub: 'u1' });
        h.isTokenRevoked.mockResolvedValue(false);
        await (0, vitest_1.expect)((0, token_service_1.verifyAccessToken)('t')).rejects.toThrow(jsonwebtoken_1.default.JsonWebTokenError);
        (0, vitest_1.expect)(h.isTokenRevoked).not.toHaveBeenCalled();
    });
    (0, vitest_1.it)('verifyAccessToken throws if token is revoked', async () => {
        vitest_1.vi.spyOn(jsonwebtoken_1.default, 'verify').mockReturnValue({
            sub: 'u1',
            jti: 'j1',
            exp: 2_000_000_000,
            iat: 1_900_000_000,
        });
        h.isTokenRevoked.mockResolvedValue(true);
        await (0, vitest_1.expect)((0, token_service_1.verifyAccessToken)('t')).rejects.toThrow(jsonwebtoken_1.default.JsonWebTokenError);
        (0, vitest_1.expect)(h.isTokenRevoked).toHaveBeenCalledWith({
            kind: 'access',
            jti: 'j1',
        });
    });
    (0, vitest_1.it)('verifyAccessToken returns decoded payload when not revoked', async () => {
        vitest_1.vi.spyOn(jsonwebtoken_1.default, 'verify').mockReturnValue({
            sub: 'u1',
            jti: 'j1',
            exp: 2_000_000_000,
            iat: 1_900_000_000,
        });
        h.isTokenRevoked.mockResolvedValue(false);
        const p = await (0, token_service_1.verifyAccessToken)('t');
        (0, vitest_1.expect)(p.sub).toBe('u1');
        (0, vitest_1.expect)(p.jti).toBe('j1');
        (0, vitest_1.expect)(h.isTokenRevoked).toHaveBeenCalledWith({
            kind: 'access',
            jti: 'j1',
        });
    });
    (0, vitest_1.it)('verifyRefreshToken throws if token is revoked', async () => {
        vitest_1.vi.spyOn(jsonwebtoken_1.default, 'verify').mockReturnValue({
            sub: 'u2',
            jti: 'jr1',
            exp: 2_000_000_000,
            iat: 1_900_000_000,
        });
        h.isTokenRevoked.mockResolvedValue(true);
        await (0, vitest_1.expect)((0, token_service_1.verifyRefreshToken)('t')).rejects.toThrow(jsonwebtoken_1.default.JsonWebTokenError);
        (0, vitest_1.expect)(h.isTokenRevoked).toHaveBeenCalledWith({
            kind: 'refresh',
            jti: 'jr1',
        });
    });
});
