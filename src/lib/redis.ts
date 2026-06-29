import Redis, { type RedisOptions } from 'ioredis';
import { env } from '../config/env';

function buildRedisOptions(overrides: Partial<RedisOptions> = {}): RedisOptions {
    return {
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
        enableReadyCheck: true,
        lazyConnect: env.NODE_ENV === 'test',
        // Do not let ordinary HTTP-path commands wait forever behind reconnects.
        // Blocking stream consumers get their own clients with maxRetriesPerRequest=null.
        maxRetriesPerRequest: 3,
        connectTimeout: 2000,
        retryStrategy: (times) => Math.min(times * 100, 1000),
        ...overrides,
    };
}

export function createRedisClient(overrides: Partial<RedisOptions> = {}) {
    return new Redis(buildRedisOptions(overrides));
}

export const redis = createRedisClient({
    connectionName: 'control-plane:main',
});
