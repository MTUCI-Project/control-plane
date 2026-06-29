"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pingDb = pingDb;
exports.getHealth = getHealth;
exports.pingStorage = pingStorage;
exports.pingRedis = pingRedis;
const prisma_1 = require("../../lib/prisma");
const env_1 = require("../../config/env");
const minio_1 = require("../../lib/minio");
const redis_1 = require("../../lib/redis");
async function pingDb() {
    await prisma_1.prisma.$queryRaw `SELECT 1`;
}
function getHealth() {
    return {
        status: 'ok',
        env: env_1.env.NODE_ENV,
        timestamp: new Date().toISOString(),
        uptimeSec: Math.floor(process.uptime()),
    };
}
async function pingStorage() {
    const exists = await minio_1.minio.bucketExists(env_1.env.MINIO_BUCKET);
    return { bucket: env_1.env.MINIO_BUCKET, exists };
}
async function pingRedis() {
    const res = await redis_1.redis.ping();
    if (res !== 'PONG') {
        throw new Error(`Redis ping failed: ${res}`);
    }
}
