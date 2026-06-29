"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const app_1 = require("./app");
const env_1 = require("./config/env");
const logger_1 = require("./config/logger");
const prisma_1 = require("./lib/prisma");
const minio_1 = require("./lib/minio");
const redis_1 = require("./lib/redis");
const runtime_service_1 = require("./domain/radio/runtime.service");
const app = (0, app_1.createApp)();
async function start() {
    await (0, minio_1.ensureBucket)();
    const stopRadioRuntime = (0, runtime_service_1.startRadioRuntime)();
    const server = app.listen(env_1.env.PORT, () => {
        logger_1.logger.info({ port: env_1.env.PORT, env: env_1.env.NODE_ENV }, 'Server started');
    });
    let shuttingDown = false;
    async function shutdown(signal) {
        if (shuttingDown)
            return;
        shuttingDown = true;
        logger_1.logger.info({ signal }, 'Shutting down...');
        stopRadioRuntime();
        // Stop accepting new connections
        server.close(async () => {
            logger_1.logger.info('HTTP server closed');
            try {
                await prisma_1.prisma.$disconnect();
                logger_1.logger.info('Prisma disconnected');
                redis_1.redis.disconnect();
            }
            catch (err) {
                logger_1.logger.error({ err }, 'Failed to disconnect Prisma');
            }
            finally {
                // Give streams a moment to flush
                setTimeout(() => process.exit(0), 50).unref();
            }
        });
        // Hard exit fallback
        setTimeout(() => {
            logger_1.logger.error({ signal }, 'Forced shutdown');
            process.exit(1);
        }, 10_000).unref();
    }
    process.on('SIGINT', () => void shutdown('SIGINT'));
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
}
start().catch((err) => {
    logger_1.logger.fatal({ err }, 'Failed to start server');
    process.exit(1);
});
