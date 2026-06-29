"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
require("dotenv/config");
const zod_1 = require("zod");
const LogIntervalSchema = zod_1.z.string().regex(/^\d+(d|h|m|s|M)$/);
const LogSizeSchema = zod_1.z.string().regex(/^\d+(B|K|M|G)$/);
const EnvSchema = zod_1.z.object({
    NODE_ENV: zod_1.z
        .enum(['development', 'test', 'production'])
        .default('development'),
    PORT: zod_1.z.coerce.number().int().positive().max(65535).default(3000),
    LOG_LEVEL: zod_1.z
        .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
        .default('info'),
    // ===== Logging =====
    LOG_DIR: zod_1.z.string().default('./logs'),
    LOG_TO_FILE: zod_1.z.enum(['true', 'false']).default('true'),
    // ===== Split files =====
    LOG_APP_FILE_BASENAME: zod_1.z.string().default('app.log'),
    LOG_ACCESS_FILE_BASENAME: zod_1.z.string().default('access.log'),
    LOG_ERROR_FILE_BASENAME: zod_1.z.string().default('error.log'),
    LOG_ROTATE_INTERVAL: LogIntervalSchema.default('1d'),
    LOG_ROTATE_SIZE: LogSizeSchema.default('50M'),
    LOG_MAX_FILES: zod_1.z.coerce.number().int().positive().default(14),
    // ===== Redis =====
    REDIS_HOST: zod_1.z.string().min(1),
    REDIS_PORT: zod_1.z.coerce.number().int().positive(),
    // ===== External storage =====
    DATABASE_URL: zod_1.z.string().min(1),
    MINIO_ENDPOINT: zod_1.z.string().min(1),
    MINIO_PORT: zod_1.z.coerce.number().int().positive(),
    MINIO_USE_SSL: zod_1.z.enum(['true', 'false']).default('false'),
    MINIO_ACCESS_KEY: zod_1.z.string().min(1),
    MINIO_SECRET_KEY: zod_1.z.string().min(1),
    MINIO_BUCKET: zod_1.z.string().min(1),
    MINIO_PRESIGN_EXPIRES: zod_1.z.coerce.number().int().positive().default(3600),
    MAX_UPLOAD_BYTES: zod_1.z.coerce.number().int().positive().default(104857600),
    MAX_AUDIO_DURATION_SEC: zod_1.z.coerce.number().int().positive().default(21600),
    // ===== Radio Engine =====
    RADIO_ENGINE_URL: zod_1.z.string().url().default('http://127.0.0.1:8080'),
    RADIO_ENGINE_TOKEN: zod_1.z.string().optional(),
    PUBLIC_STREAM_BASE_URL: zod_1.z.string().url().default('http://localhost:8000'),
    STATION_LIMIT_PER_USER: zod_1.z.coerce.number().int().positive().default(10),
    // ===== Streams / TTS =====
    ENGINE_EVENTS_STREAM: zod_1.z.string().min(1).default('radio.events'),
    TTS_REQUESTS_STREAM: zod_1.z.string().min(1).default('tts.requests'),
    TTS_EVENTS_STREAM: zod_1.z.string().min(1).default('tts.events'),
    STREAM_CONSUMER_NAME: zod_1.z.string().min(1).default('control-plane'),
    // ===== JWT =====
    JWT_SECRET: zod_1.z.string().min(32),
    JWT_EXPIRES_IN: zod_1.z.coerce.number().int().positive().default(900),
    JWT_REFRESH_SECRET: zod_1.z.string().min(32),
    JWT_REFRESH_EXPIRES_IN: zod_1.z.coerce.number().int().positive().default(2592000),
    // ===== SEED =====
    SEED_DEV_USERS: zod_1.z.enum(['true', 'false']).default('false'),
    SEED_ADMIN_EMAIL: zod_1.z.string().email().default('admin@example.local'),
    SEED_ADMIN_PASSWORD: zod_1.z.string().min(8).default('admin12345'),
    SEED_USER_EMAIL: zod_1.z.string().email().default('user@example.local'),
    SEED_USER_PASSWORD: zod_1.z.string().min(8).default('user12345'),
    SEED_DELETED_EMAIL: zod_1.z.string().email().default('deleted@example.local'),
    SEED_DELETED_PASSWORD: zod_1.z.string().min(8).default('deleted12345'),
});
const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
    console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
    process.exit(1);
}
exports.env = parsed.data;
