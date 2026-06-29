"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.redis = void 0;
exports.createRedisClient = createRedisClient;
const ioredis_1 = __importDefault(require("ioredis"));
const env_1 = require("../config/env");
function buildRedisOptions(overrides = {}) {
    return {
        host: env_1.env.REDIS_HOST,
        port: env_1.env.REDIS_PORT,
        enableReadyCheck: true,
        lazyConnect: env_1.env.NODE_ENV === 'test',
        // Do not let ordinary HTTP-path commands wait forever behind reconnects.
        // Blocking stream consumers get their own clients with maxRetriesPerRequest=null.
        maxRetriesPerRequest: 3,
        connectTimeout: 2000,
        retryStrategy: (times) => Math.min(times * 100, 1000),
        ...overrides,
    };
}
function createRedisClient(overrides = {}) {
    return new ioredis_1.default(buildRedisOptions(overrides));
}
exports.redis = createRedisClient({
    connectionName: 'control-plane:main',
});
