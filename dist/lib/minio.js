"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.minio = void 0;
exports.ensureBucket = ensureBucket;
const minio_1 = require("minio");
const env_1 = require("../config/env");
const logger_1 = require("../config/logger");
exports.minio = new minio_1.Client({
    endPoint: env_1.env.MINIO_ENDPOINT,
    port: env_1.env.MINIO_PORT,
    useSSL: env_1.env.MINIO_USE_SSL === 'true',
    accessKey: env_1.env.MINIO_ACCESS_KEY,
    secretKey: env_1.env.MINIO_SECRET_KEY,
});
async function ensureBucket() {
    const exists = await exports.minio.bucketExists(env_1.env.MINIO_BUCKET);
    if (!exists) {
        logger_1.logger.info({ bucket: env_1.env.MINIO_BUCKET }, 'MinIO bucket not found, creating...');
        await exports.minio.makeBucket(env_1.env.MINIO_BUCKET);
        logger_1.logger.info({ bucket: env_1.env.MINIO_BUCKET }, 'MinIO bucket created');
    }
    else {
        logger_1.logger.info({ bucket: env_1.env.MINIO_BUCKET }, 'MinIO bucket exists');
    }
}
