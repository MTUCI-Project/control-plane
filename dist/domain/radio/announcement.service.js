"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAudioAnnouncement = createAudioAnnouncement;
exports.createTtsAnnouncement = createTtsAnnouncement;
exports.getAnnouncementJob = getAnnouncementJob;
exports.markTtsReady = markTtsReady;
exports.markTtsFailed = markTtsFailed;
exports.sendAnnouncementToEngine = sendAnnouncementToEngine;
const crypto_1 = require("crypto");
const prisma_1 = require("../../lib/prisma");
const redis_1 = require("../../lib/redis");
const env_1 = require("../../config/env");
const ApiError_1 = require("../../http/errors/ApiError");
const keyBuilder_1 = require("../../storage/media/keyBuilder");
const audio_service_1 = require("../../storage/media/audio.service");
const engine_client_1 = require("./engine.client");
const station_service_1 = require("./station.service");
async function createAudioAnnouncement(params) {
    await (0, station_service_1.ensureStationOwner)(params.stationId, params.userId);
    const jobId = (0, crypto_1.randomUUID)();
    const objectKey = (0, keyBuilder_1.buildAnnouncementKey)({
        stationId: params.stationId,
        jobId,
        filename: params.file.originalname,
    });
    const uploaded = await (0, audio_service_1.uploadAudioObject)({ file: params.file, objectKey });
    const job = await prisma_1.prisma.announcementJob.create({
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
    return prisma_1.prisma.announcementJob.findUnique({ where: { id: job.id } });
}
async function createTtsAnnouncement(params) {
    await (0, station_service_1.ensureStationOwner)(params.stationId, params.userId);
    const jobId = (0, crypto_1.randomUUID)();
    const objectKey = (0, keyBuilder_1.buildTtsOutputKey)({
        stationId: params.stationId,
        jobId,
    });
    const job = await prisma_1.prisma.announcementJob.create({
        data: {
            id: jobId,
            stationId: params.stationId,
            kind: 'tts',
            status: 'generating',
            title: params.title ?? null,
            text: params.text,
            voiceId: params.voiceId,
            language: 'ru-RU',
            bucket: env_1.env.MINIO_BUCKET,
            objectKey,
        },
    });
    await redis_1.redis.xadd(env_1.env.TTS_REQUESTS_STREAM, '*', 'jobId', job.id, 'stationId', params.stationId, 'text', params.text, 'voiceId', params.voiceId, 'language', 'ru-RU', 'bucket', env_1.env.MINIO_BUCKET, 'objectKey', objectKey, 'correlationId', job.id);
    return job;
}
async function getAnnouncementJob(userId, jobId) {
    const job = await prisma_1.prisma.announcementJob.findFirst({
        where: { id: jobId, station: { ownerId: userId, deletedAt: null } },
    });
    if (!job)
        throw (0, ApiError_1.apiError)(404, 'ANNOUNCEMENT_NOT_FOUND', 'Announcement not found');
    return job;
}
async function markTtsReady(params) {
    const job = await prisma_1.prisma.announcementJob.findUnique({
        where: { id: params.jobId },
    });
    if (!job || job.kind !== 'tts')
        return;
    await prisma_1.prisma.announcementJob.update({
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
async function markTtsFailed(params) {
    const job = await prisma_1.prisma.announcementJob.findUnique({
        where: { id: params.jobId },
    });
    if (!job || job.kind !== 'tts')
        return;
    await prisma_1.prisma.announcementJob.update({
        where: { id: job.id },
        data: {
            status: 'failed',
            errorCode: params.errorCode ?? 'TTS_FAILED',
            errorMessage: params.errorMessage ?? 'TTS generation failed',
        },
    });
}
async function sendAnnouncementToEngine(jobId) {
    const job = await prisma_1.prisma.announcementJob.findUnique({ where: { id: jobId } });
    if (!job || !job.bucket || !job.objectKey || job.status === 'sent')
        return;
    await engine_client_1.radioEngine.addAnnouncement({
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
    await prisma_1.prisma.announcementJob.update({
        where: { id: job.id },
        data: { status: 'sent', sentAt: new Date() },
    });
}
