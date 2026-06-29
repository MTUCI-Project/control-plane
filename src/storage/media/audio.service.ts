import { randomUUID } from 'crypto';
import { tmpdir } from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import ffprobeStatic from 'ffprobe-static';
import { minio } from '../../lib/minio';
import { env } from '../../config/env';
import { apiError } from '../../http/errors/ApiError';

export type UploadedAudio = {
    bucket: string;
    objectKey: string;
    mimeType: string;
    sizeBytes: number;
    durationMs: number | null;
};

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

export function assertAudioUpload(file: Express.Multer.File | undefined) {
    if (!file) throw apiError(400, 'FILE_REQUIRED', 'Audio file is required');
    if (file.size <= 0) throw apiError(400, 'EMPTY_FILE', 'Audio file is empty');
    if (file.size > env.MAX_UPLOAD_BYTES) {
        throw apiError(413, 'FILE_TOO_LARGE', 'Audio file is too large');
    }
    if (!allowedMime.has(file.mimetype)) {
        throw apiError(400, 'UNSUPPORTED_MEDIA_TYPE', 'Unsupported audio type', {
            mimeType: file.mimetype,
        });
    }
}

async function probeDurationMs(buffer: Buffer, filename: string) {
    const tempPath = path.join(
        tmpdir(),
        `oncast-${Date.now()}-${randomUUID()}-${path.basename(filename)}`,
    );
    await fs.writeFile(tempPath, buffer);
    try {
        const durationSec = await new Promise<number | null>((resolve, reject) => {
            const child = spawn(ffprobeStatic.path, [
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
        if (durationSec !== null && durationSec > env.MAX_AUDIO_DURATION_SEC) {
            throw apiError(400, 'AUDIO_TOO_LONG', 'Audio duration exceeds limit', {
                maxDurationSec: env.MAX_AUDIO_DURATION_SEC,
            });
        }
        return durationSec === null ? null : Math.round(durationSec * 1000);
    } finally {
        await fs.unlink(tempPath).catch(() => undefined);
    }
}

export async function uploadAudioObject(params: {
    file: Express.Multer.File;
    objectKey: string;
}): Promise<UploadedAudio> {
    assertAudioUpload(params.file);
    const durationMs = await probeDurationMs(
        params.file.buffer,
        params.file.originalname,
    );
    await minio.putObject(
        env.MINIO_BUCKET,
        params.objectKey,
        params.file.buffer,
        params.file.size,
        { 'Content-Type': params.file.mimetype },
    );
    return {
        bucket: env.MINIO_BUCKET,
        objectKey: params.objectKey,
        mimeType: params.file.mimetype,
        sizeBytes: params.file.size,
        durationMs,
    };
}
