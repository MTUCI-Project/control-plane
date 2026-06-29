"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertAudioUpload = assertAudioUpload;
exports.uploadAudioObject = uploadAudioObject;
const crypto_1 = require("crypto");
const os_1 = require("os");
const path_1 = __importDefault(require("path"));
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const ffprobe_static_1 = __importDefault(require("ffprobe-static"));
const minio_1 = require("../../lib/minio");
const env_1 = require("../../config/env");
const ApiError_1 = require("../../http/errors/ApiError");
const allowedMime = new Set([
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/flac',
    'audio/x-flac',
    'audio/ogg',
    'audio/aac',
    'audio/mp4',
]);
function assertAudioUpload(file) {
    if (!file)
        throw (0, ApiError_1.apiError)(400, 'FILE_REQUIRED', 'Audio file is required');
    if (file.size <= 0)
        throw (0, ApiError_1.apiError)(400, 'EMPTY_FILE', 'Audio file is empty');
    if (file.size > env_1.env.MAX_UPLOAD_BYTES) {
        throw (0, ApiError_1.apiError)(413, 'FILE_TOO_LARGE', 'Audio file is too large');
    }
    if (!allowedMime.has(file.mimetype)) {
        throw (0, ApiError_1.apiError)(400, 'UNSUPPORTED_MEDIA_TYPE', 'Unsupported audio type', {
            mimeType: file.mimetype,
        });
    }
}
async function probeDurationMs(buffer, filename) {
    const tempPath = path_1.default.join((0, os_1.tmpdir)(), `oncast-${Date.now()}-${(0, crypto_1.randomUUID)()}-${path_1.default.basename(filename)}`);
    await fs_1.promises.writeFile(tempPath, buffer);
    try {
        const durationSec = await new Promise((resolve, reject) => {
            const child = (0, child_process_1.spawn)(ffprobe_static_1.default.path, [
                '-v',
                'error',
                '-show_entries',
                'format=duration',
                '-of',
                'default=noprint_wrappers=1:nokey=1',
                tempPath,
            ]);
            let out = '';
            let err = '';
            child.stdout.on('data', (chunk) => {
                out += String(chunk);
            });
            child.stderr.on('data', (chunk) => {
                err += String(chunk);
            });
            child.on('error', reject);
            child.on('close', (code) => {
                if (code !== 0) {
                    reject(new Error(err || `ffprobe exited with ${code}`));
                    return;
                }
                const parsed = Number(out.trim());
                resolve(Number.isFinite(parsed) ? parsed : null);
            });
        });
        if (durationSec !== null && durationSec > env_1.env.MAX_AUDIO_DURATION_SEC) {
            throw (0, ApiError_1.apiError)(400, 'AUDIO_TOO_LONG', 'Audio duration exceeds limit', {
                maxDurationSec: env_1.env.MAX_AUDIO_DURATION_SEC,
            });
        }
        return durationSec === null ? null : Math.round(durationSec * 1000);
    }
    finally {
        await fs_1.promises.unlink(tempPath).catch(() => undefined);
    }
}
async function uploadAudioObject(params) {
    assertAudioUpload(params.file);
    const durationMs = await probeDurationMs(params.file.buffer, params.file.originalname);
    await minio_1.minio.putObject(env_1.env.MINIO_BUCKET, params.objectKey, params.file.buffer, params.file.size, { 'Content-Type': params.file.mimetype });
    return {
        bucket: env_1.env.MINIO_BUCKET,
        objectKey: params.objectKey,
        mimeType: params.file.mimetype,
        sizeBytes: params.file.size,
        durationMs,
    };
}
