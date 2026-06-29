"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generalRateLimit = generalRateLimit;
exports.authRateLimit = authRateLimit;
exports.loginRateLimit = loginRateLimit;
const rate_limiter_flexible_1 = require("rate-limiter-flexible");
const redis_1 = require("../../lib/redis");
const ApiError_1 = require("../errors/ApiError");
const env_1 = require("../../config/env");
// ---------- helpers ----------
function clientIp(req) {
    return req.ip || req.socket.remoteAddress || 'unknown';
}
function keyByIp(req) {
    return `ip:${clientIp(req)}`;
}
function keyByUserOrIp(req) {
    const userId = req.user?.id;
    return userId ? `u:${userId}` : keyByIp(req);
}
function emailKey(req) {
    const email = String(req.body?.email ?? '')
        .trim()
        .toLowerCase();
    return `email:${email || 'unknown'}`;
}
// ---------- GENERAL limiter ----------
const generalLimiter = new rate_limiter_flexible_1.RateLimiterRedis({
    storeClient: redis_1.redis,
    keyPrefix: 'rl:api',
    points: 120,
    duration: 60, // 300 req / minute
});
async function generalRateLimit(req, _res, next) {
    if (env_1.env.NODE_ENV === 'test')
        return next();
    if (req.path.startsWith('/auth'))
        return next();
    try {
        await generalLimiter.consume(keyByUserOrIp(req), 1);
        return next();
    }
    catch {
        return next((0, ApiError_1.apiError)(429, 'TOO_MANY_REQUESTS', 'Rate limit exceeded'));
    }
}
// ---------- AUTH limiter (глобально на /auth) ----------
const authLimiter = new rate_limiter_flexible_1.RateLimiterRedis({
    storeClient: redis_1.redis,
    keyPrefix: 'rl:auth',
    points: 120,
    duration: 60, // 120 auth-req / minute / IP
});
async function authRateLimit(req, _res, next) {
    if (env_1.env.NODE_ENV === 'test')
        return next();
    try {
        await authLimiter.consume(keyByIp(req), 1);
        return next();
    }
    catch {
        return next((0, ApiError_1.apiError)(429, 'TOO_MANY_REQUESTS', 'Too many auth requests'));
    }
}
// ---------- Login bruteforce limiter ----------
const loginByIp = new rate_limiter_flexible_1.RateLimiterRedis({
    storeClient: redis_1.redis,
    keyPrefix: 'rl:login:ip',
    points: 20,
    duration: 60, // 20/min per IP
});
const loginByUser = new rate_limiter_flexible_1.RateLimiterRedis({
    storeClient: redis_1.redis,
    keyPrefix: 'rl:login:user',
    points: 10,
    duration: 60, // 10/min per email
});
async function loginRateLimit(req, _res, next) {
    if (env_1.env.NODE_ENV === 'test')
        return next();
    try {
        await Promise.all([
            loginByIp.consume(keyByIp(req), 1),
            loginByUser.consume(emailKey(req), 1),
        ]);
        return next();
    }
    catch {
        return next((0, ApiError_1.apiError)(429, 'TOO_MANY_REQUESTS', 'Too many login attempts'));
    }
}
