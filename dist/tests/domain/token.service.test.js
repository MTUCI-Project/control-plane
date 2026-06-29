"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
vitest_1.vi.mock('../../domain/auth/tokenBlacklist.service', () => ({
    isTokenRevoked: vitest_1.vi.fn().mockResolvedValue(false),
}));
const token_service_1 = require("../../domain/auth/token.service");
(0, vitest_1.describe)('token.service', () => {
    (0, vitest_1.it)('sign/verify access token roundtrip', async () => {
        const token = (0, token_service_1.signAccessToken)({ sub: 'u1' });
        const payload = await (0, token_service_1.verifyAccessToken)(token);
        (0, vitest_1.expect)(payload.sub).toBe('u1');
        (0, vitest_1.expect)(payload.jti).toBeTruthy();
        (0, vitest_1.expect)(payload.exp).toBeTypeOf('number');
    });
    (0, vitest_1.it)('sign/verify refresh token roundtrip', async () => {
        const token = (0, token_service_1.signRefreshToken)({ sub: 'u2' });
        const payload = await (0, token_service_1.verifyRefreshToken)(token);
        (0, vitest_1.expect)(payload.sub).toBe('u2');
        (0, vitest_1.expect)(payload.jti).toBeTruthy();
        (0, vitest_1.expect)(payload.exp).toBeTypeOf('number');
    });
    (0, vitest_1.it)('verifyAccessToken throws on invalid token', async () => {
        await (0, vitest_1.expect)((0, token_service_1.verifyAccessToken)('nope')).rejects.toThrow(jsonwebtoken_1.default.JsonWebTokenError);
    });
    (0, vitest_1.it)('verifyRefreshToken throws on invalid token', async () => {
        await (0, vitest_1.expect)((0, token_service_1.verifyRefreshToken)('nope')).rejects.toThrow(jsonwebtoken_1.default.JsonWebTokenError);
    });
});
