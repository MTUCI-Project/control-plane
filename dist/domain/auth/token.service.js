"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.signAccessToken = signAccessToken;
exports.verifyAccessToken = verifyAccessToken;
exports.signRefreshToken = signRefreshToken;
exports.verifyRefreshToken = verifyRefreshToken;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../../config/env");
const uuid_1 = require("uuid");
const tokenBlacklist_service_1 = require("./tokenBlacklist.service");
function signAccessToken(payload) {
    return jsonwebtoken_1.default.sign({ sub: payload.sub, jti: (0, uuid_1.v4)() }, env_1.env.JWT_SECRET, {
        expiresIn: env_1.env.JWT_EXPIRES_IN,
    });
}
async function verifyAccessToken(token) {
    const decoded = jsonwebtoken_1.default.verify(token, env_1.env.JWT_SECRET);
    if (!decoded.jti || !decoded.exp) {
        throw new jsonwebtoken_1.default.JsonWebTokenError('Invalid token payload');
    }
    const revoked = await (0, tokenBlacklist_service_1.isTokenRevoked)({ kind: 'access', jti: decoded.jti });
    if (revoked) {
        throw new jsonwebtoken_1.default.JsonWebTokenError('Token revoked');
    }
    return decoded;
}
function signRefreshToken(payload) {
    return jsonwebtoken_1.default.sign({ sub: payload.sub, jti: (0, uuid_1.v4)() }, env_1.env.JWT_REFRESH_SECRET, { expiresIn: env_1.env.JWT_REFRESH_EXPIRES_IN });
}
async function verifyRefreshToken(token) {
    const decoded = jsonwebtoken_1.default.verify(token, env_1.env.JWT_REFRESH_SECRET);
    if (!decoded.jti || !decoded.exp) {
        throw new jsonwebtoken_1.default.JsonWebTokenError('Invalid token payload');
    }
    const revoked = await (0, tokenBlacklist_service_1.isTokenRevoked)({ kind: 'refresh', jti: decoded.jti });
    if (revoked) {
        throw new jsonwebtoken_1.default.JsonWebTokenError('Token revoked');
    }
    return decoded;
}
