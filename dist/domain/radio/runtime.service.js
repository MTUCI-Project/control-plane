"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleEngineEvent = handleEngineEvent;
exports.startEngineEventConsumer = startEngineEventConsumer;
exports.startTtsEventConsumer = startTtsEventConsumer;
exports.startRadioRuntime = startRadioRuntime;
const redis_1 = require("../../lib/redis");
const prisma_1 = require("../../lib/prisma");
const env_1 = require("../../config/env");
const logger_1 = require("../../config/logger");
const station_service_1 = require("./station.service");
const announcement_service_1 = require("./announcement.service");
function fieldsToObject(fields) {
    const result = {};
    for (let i = 0; i < fields.length; i += 2) {
        result[String(fields[i])] = String(fields[i + 1] ?? '');
    }
    return result;
}
function parsePayload(raw) {
    if (!raw)
        return null;
    try {
        return JSON.parse(raw);
    }
    catch {
        return raw;
    }
}
async function handleEngineEvent(fields) {
    const eventId = fields.eventId;
    if (!eventId)
        return;
    const engineStationId = fields.stationId || null;
    const payload = parsePayload(fields.payload);
    const station = engineStationId
        ? await prisma_1.prisma.station.findUnique({ where: { id: engineStationId } })
        : null;
    await prisma_1.prisma.engineEvent
        .create({
        data: {
            eventId,
            type: fields.type || 'unknown',
            stationId: station?.id ?? null,
            engineStationId,
            instanceId: fields.instanceId || null,
            sequence: fields.sequence ? Number(fields.sequence) : null,
            correlationId: fields.correlationId || null,
            payload: payload,
            occurredAt: fields.timestamp ? new Date(fields.timestamp) : null,
            status: 'received',
        },
    })
        .catch((err) => {
        if (err?.code === 'P2002')
            return null;
        throw err;
    });
    if (station) {
        await prisma_1.prisma.station.update({
            where: { id: station.id },
            data: {
                runtimeSnapshot: payload,
                lastEngineEventId: eventId,
            },
        });
    }
    if (station &&
        ['queue.low', 'track.finished', 'media.failure'].includes(fields.type)) {
        await (0, station_service_1.refillQueue)(station.id);
    }
    await prisma_1.prisma.engineEvent
        .update({
        where: { eventId },
        data: { status: 'processed', processedAt: new Date() },
    })
        .catch(() => undefined);
}
async function handleTtsEvent(fields) {
    const jobId = fields.jobId;
    if (!jobId)
        return;
    if (fields.status === 'ready') {
        await (0, announcement_service_1.markTtsReady)({
            jobId,
            bucket: fields.bucket,
            objectKey: fields.objectKey,
            versionId: fields.versionId || null,
        });
        return;
    }
    if (fields.status === 'failed') {
        await (0, announcement_service_1.markTtsFailed)({
            jobId,
            errorCode: fields.errorCode,
            errorMessage: fields.errorMessage,
        });
    }
}
function startStreamLoop(params) {
    let stopped = false;
    let lastId = '0-0';
    // XREAD ... BLOCK occupies the Redis connection until it returns.
    // Never share this client with HTTP-path commands like rate limits, token
    // revocation checks or TTS enqueue, otherwise normal requests wait behind
    // the blocking stream reads.
    const streamRedis = (0, redis_1.createRedisClient)({
        connectionName: `control-plane:stream:${params.stream}`,
        maxRetriesPerRequest: null,
    });
    async function tick() {
        while (!stopped) {
            try {
                const result = (await streamRedis.xread('BLOCK', 5000, 'COUNT', 10, 'STREAMS', params.stream, lastId));
                if (!result)
                    continue;
                for (const [, messages] of result) {
                    for (const [id, fields] of messages) {
                        lastId = id;
                        await params.handler(fieldsToObject(fields));
                    }
                }
            }
            catch (err) {
                if (!stopped) {
                    logger_1.logger.error({ err, stream: params.stream }, params.name);
                    await new Promise((resolve) => setTimeout(resolve, 1000));
                }
            }
        }
    }
    void tick();
    return () => {
        stopped = true;
        streamRedis.disconnect();
    };
}
function startEngineEventConsumer() {
    return startStreamLoop({
        stream: env_1.env.ENGINE_EVENTS_STREAM,
        name: 'engine event consumer failed',
        handler: handleEngineEvent,
    });
}
function startTtsEventConsumer() {
    return startStreamLoop({
        stream: env_1.env.TTS_EVENTS_STREAM,
        name: 'tts event consumer failed',
        handler: handleTtsEvent,
    });
}
function startRadioRuntime() {
    const stops = [
        startEngineEventConsumer(),
        startTtsEventConsumer(),
    ];
    void (0, station_service_1.reconcileOnAirStations)().catch((err) => {
        logger_1.logger.error({ err }, 'failed to reconcile radio-engine state');
    });
    const interval = setInterval(() => {
        void (0, station_service_1.reconcileDailySchedules)().catch((err) => {
            logger_1.logger.error({ err }, 'failed to reconcile daily schedules');
        });
    }, 60_000);
    interval.unref();
    return () => {
        clearInterval(interval);
        for (const stop of stops)
            stop();
    };
}
