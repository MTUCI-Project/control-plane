"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.blacklistKey = blacklistKey;
exports.revokeToken = revokeToken;
exports.isTokenRevoked = isTokenRevoked;
const redis_1 = require("../../lib/redis");
function nowSec() {
    return Math.floor(Date.now() / 1000);
}
function blacklistKey(kind, jti) {
    return `bl:${kind}:${jti}`;
}
async function revokeToken(params) {
    const ttl = params.exp - nowSec();
    if (ttl <= 0)
        return;
    await redis_1.redis.set(blacklistKey(params.kind, params.jti), '1', 'EX', ttl);
}
async function isTokenRevoked(params) {
    const v = await redis_1.redis.get(blacklistKey(params.kind, params.jti));
    return v === '1';
}
