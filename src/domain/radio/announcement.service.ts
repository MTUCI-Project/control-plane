import { randomUUID } from 'crypto';
import { prisma } from '../../lib/prisma';
import { redis } from '../../lib/redis';
import { env } from '../../config/env';
import { apiError } from '../../http/errors/ApiError';
import { buildAnnouncementKey, buildTtsOutputKey } from '../../storage/media/keyBuilder';
import { uploadAudioObject } from '../../storage/media/audio.service';
import { radioEngine } from './engine.client';
import { ensureStationOwner } from './station.service';

export async function createAudioAnnouncement(params: {
    userId: string;
    stationId: string;
    file: Express.Multer.File;
    title?: string;
}) {
    await ensureStationOwner(params.stationId, params.userId);
    const jobId = randomUUID();
    const objectKey = buildAnnouncementKey({
        stationId: params.stationId,
        jobId,
        filename: params.file.originalname,
    });
    const uploaded = await uploadAudioObject({ file: params.file, objectKey });
    const job = await prisma.announcementJob.create({
        data: {
            id: jobId,
            stationId: params.stationId,
            kind: 'uploaded_audio',
            status: 'ready',
            title: params.title ?? params.file.originalname,
            bucket: uploaded.bucket,
            objectKey: uploaded.objectKey,
            mimeType: uploaded.mimeType,
            sizeBytes: uploaded.sizeBytes,
            durationMs: uploaded.durationMs,
        },
    });
    await sendAnnouncementToEngine(job.id);
    return prisma.announcementJob.findUnique({ where: { id: job.id } });
}

export async function createTtsAnnouncement(params: {
    userId: string;
    stationId: string;
    text: string;
    voiceId: string;
    title?: string;
}) {
    await ensureStationOwner(params.stationId, params.userId);
    const jobId = randomUUID();
    const objectKey = buildTtsOutputKey({
        stationId: params.stationId,
        jobId,
    });
    const job = await prisma.announcementJob.create({
        data: {
            id: jobId,
            stationId: params.stationId,
            kind: 'tts',
            status: 'generating',
            title: params.title ?? null,
            text: params.text,
            voiceId: params.voiceId,
            language: 'ru-RU',
            bucket: env.MINIO_BUCKET,
            objectKey,
        },
    });
    await redis.xadd(
        env.TTS_REQUESTS_STREAM,
        '*',
        'jobId',
        job.id,
        'stationId',
        params.stationId,
        'text',
        params.text,
        'voiceId',
        params.voiceId,
        'language',
        'ru-RU',
        'bucket',
        env.MINIO_BUCKET,
        'objectKey',
        objectKey,
        'correlationId',
        job.id,
    );
    return job;
}

export async function getAnnouncementJob(userId: string, jobId: string) {
    const job = await prisma.announcementJob.findFirst({
        where: { id: jobId, station: { ownerId: userId, deletedAt: null } },
    });
    if (!job) throw apiError(404, 'ANNOUNCEMENT_NOT_FOUND', 'Announcement not found');
    return job;
}

export async function markTtsReady(params: {
    jobId: string;
    bucket: string;
    objectKey: string;
    versionId?: string | null;
}) {
    const job = await prisma.announcementJob.findUnique({
        where: { id: params.jobId },
    });
    if (!job || job.kind !== 'tts') return;
    await prisma.announcementJob.update({
        where: { id: job.id },
        data: {
            status: 'ready',
            bucket: params.bucket,
            objectKey: params.objectKey,
            versionId: params.versionId ?? null,
            errorCode: null,
            errorMessage: null,
        },
    });
    await sendAnnouncementToEngine(job.id);
}

export async function markTtsFailed(params: {
    jobId: string;
    errorCode?: string;
    errorMessage?: string;
}) {
    const job = await prisma.announcementJob.findUnique({
        where: { id: params.jobId },
    });
    if (!job || job.kind !== 'tts') return;
    await prisma.announcementJob.update({
        where: { id: job.id },
        data: {
            status: 'failed',
            errorCode: params.errorCode ?? 'TTS_FAILED',
            errorMessage: params.errorMessage ?? 'TTS generation failed',
        },
    });
}

export async function sendAnnouncementToEngine(jobId: string) {
    const job = await prisma.announcementJob.findUnique({ where: { id: jobId } });
    if (!job || !job.bucket || !job.objectKey || job.status === 'sent') return;
    await radioEngine.addAnnouncement({
        stationId: job.stationId,
        commandId: `${job.kind === 'tts' ? 'tts' : 'audio'}:${job.id}`,
        media: {
            bucket: job.bucket,
            objectKey: job.objectKey,
            versionId: job.versionId,
        },
        title: job.title,
        metadata: { announcementJobId: job.id, kind: job.kind },
        correlationId: job.id,
    });
    await prisma.announcementJob.update({
        where: { id: job.id },
        data: { status: 'sent', sentAt: new Date() },
    });
}
