import 'dotenv/config';
import { z } from 'zod';

const LogIntervalSchema = z.string().regex(/^\d+(d|h|m|s|M)$/);
const LogSizeSchema = z.string().regex(/^\d+(B|K|M|G)$/);

const EnvSchema = z.object({
    NODE_ENV: z
        .enum(['development', 'test', 'production'])
        .default('development'),
    PORT: z.coerce.number().int().positive().max(65535).default(3000),
    LOG_LEVEL: z
        .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
        .default('info'),

    // ===== Logging =====
    LOG_DIR: z.string().default('./logs'),
    LOG_TO_FILE: z.enum(['true', 'false']).default('true'),

    // ===== Split files =====
    LOG_APP_FILE_BASENAME: z.string().default('app.log'),
    LOG_ACCESS_FILE_BASENAME: z.string().default('access.log'),
    LOG_ERROR_FILE_BASENAME: z.string().default('error.log'),

    LOG_ROTATE_INTERVAL: LogIntervalSchema.default('1d'),
    LOG_ROTATE_SIZE: LogSizeSchema.default('50M'),
    LOG_MAX_FILES: z.coerce.number().int().positive().default(14),

    // ===== Redis =====
    REDIS_HOST: z.string().min(1),
    REDIS_PORT: z.coerce.number().int().positive(),

    // ===== External storage =====
    DATABASE_URL: z.string().min(1),

    MINIO_ENDPOINT: z.string().min(1),
    MINIO_PORT: z.coerce.number().int().positive(),
    MINIO_USE_SSL: z.enum(['true', 'false']).default('false'),
    MINIO_ACCESS_KEY: z.string().min(1),
    MINIO_SECRET_KEY: z.string().min(1),
    MINIO_BUCKET: z.string().min(1),
    MINIO_PRESIGN_EXPIRES: z.coerce.number().int().positive().default(3600),
    MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(104857600),
    MAX_AUDIO_DURATION_SEC: z.coerce.number().int().positive().default(21600),

    // ===== Radio Engine =====
    RADIO_ENGINE_URL: z.string().url().default('http://127.0.0.1:8080'),
    RADIO_ENGINE_TOKEN: z.string().optional(),
    PUBLIC_STREAM_BASE_URL: z.string().url().default('http://localhost:8000'),
    STATION_LIMIT_PER_USER: z.coerce.number().int().positive().default(10),

    // ===== Streams / TTS =====
    ENGINE_EVENTS_STREAM: z.string().min(1).default('radio.events'),
    TTS_REQUESTS_STREAM: z.string().min(1).default('tts.requests'),
    TTS_EVENTS_STREAM: z.string().min(1).default('tts.events'),
    STREAM_CONSUMER_NAME: z.string().min(1).default('control-plane'),

    // ===== JWT =====
    JWT_SECRET: z.string().min(32),
    JWT_EXPIRES_IN: z.coerce.number().int().positive().default(900),
    JWT_REFRESH_SECRET: z.string().min(32),
    JWT_REFRESH_EXPIRES_IN: z.coerce.number().int().positive().default(2592000),

    // ===== SEED =====
    SEED_DEV_USERS: z.enum(['true', 'false']).default('false'),
    SEED_ADMIN_EMAIL: z.string().email().default('admin@example.local'),
    SEED_ADMIN_PASSWORD: z.string().min(8).default('admin12345'),
    SEED_USER_EMAIL: z.string().email().default('user@example.local'),
    SEED_USER_PASSWORD: z.string().min(8).default('user12345'),
    SEED_DELETED_EMAIL: z.string().email().default('deleted@example.local'),
    SEED_DELETED_PASSWORD: z.string().min(8).default('deleted12345'),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
    console.error(
        '❌ Invalid environment variables:',
        parsed.error.flatten().fieldErrors,
    );
    process.exit(1);
}

export const env = parsed.data;
