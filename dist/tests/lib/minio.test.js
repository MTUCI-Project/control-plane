"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const h = vitest_1.vi.hoisted(() => {
    const bucketExists = vitest_1.vi.fn();
    const makeBucket = vitest_1.vi.fn();
    const Client = vitest_1.vi.fn(function () {
        this.bucketExists = bucketExists;
        this.makeBucket = makeBucket;
    });
    const logger = {
        info: vitest_1.vi.fn(),
        warn: vitest_1.vi.fn(),
        error: vitest_1.vi.fn(),
        fatal: vitest_1.vi.fn(),
    };
    return { Client, bucketExists, makeBucket, logger };
});
vitest_1.vi.mock('minio', () => ({ Client: h.Client }));
vitest_1.vi.mock('../../config/logger', () => ({ logger: h.logger }));
vitest_1.vi.mock('../../config/env', () => ({
    env: {
        MINIO_ENDPOINT: 'localhost',
        MINIO_PORT: 9000,
        MINIO_USE_SSL: 'false',
        MINIO_ACCESS_KEY: 'x',
        MINIO_SECRET_KEY: 'y',
        MINIO_BUCKET: 'bucket',
        NODE_ENV: 'test',
    },
}));
(0, vitest_1.beforeEach)(() => {
    vitest_1.vi.resetModules();
    vitest_1.vi.clearAllMocks();
});
async function importMinio() {
    return await Promise.resolve().then(() => __importStar(require('../../lib/minio')));
}
(0, vitest_1.describe)('lib/minio.ensureBucket', () => {
    (0, vitest_1.it)('creates bucket if not exists', async () => {
        h.bucketExists.mockResolvedValue(false);
        const { ensureBucket } = await importMinio();
        await ensureBucket();
        (0, vitest_1.expect)(h.makeBucket).toHaveBeenCalledWith('bucket');
    });
    (0, vitest_1.it)('does not create bucket if exists', async () => {
        h.bucketExists.mockResolvedValue(true);
        const { ensureBucket } = await importMinio();
        await ensureBucket();
        (0, vitest_1.expect)(h.makeBucket).not.toHaveBeenCalled();
    });
});
