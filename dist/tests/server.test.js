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
(0, vitest_1.describe)('server.ts', () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.useFakeTimers();
    });
    (0, vitest_1.afterEach)(() => {
        vitest_1.vi.useRealTimers();
        vitest_1.vi.restoreAllMocks();
        vitest_1.vi.resetModules();
    });
    (0, vitest_1.it)('starts server: ensureBucket + listen + signal handlers', async () => {
        const ensureBucket = vitest_1.vi.fn().mockResolvedValue(undefined);
        const disconnect = vitest_1.vi.fn().mockResolvedValue(undefined);
        const closeCbHolders = [];
        const serverMock = {
            close: vitest_1.vi.fn((cb) => {
                closeCbHolders.push(cb);
            }),
        };
        const listenMock = vitest_1.vi.fn((_port, cb) => {
            cb?.();
            return serverMock;
        });
        const appMock = { listen: listenMock };
        const loggerMock = {
            info: vitest_1.vi.fn(),
            error: vitest_1.vi.fn(),
            fatal: vitest_1.vi.fn(),
            warn: vitest_1.vi.fn(),
            debug: vitest_1.vi.fn(),
            trace: vitest_1.vi.fn(),
        };
        const onHandlers = new Map();
        const onSpy = vitest_1.vi
            .spyOn(process, 'on')
            .mockImplementation((event, handler) => {
            onHandlers.set(String(event), handler);
            return process;
        });
        const exitSpy = vitest_1.vi.spyOn(process, 'exit').mockImplementation(((code) => {
            return undefined;
        }));
        vitest_1.vi.doMock('../app', () => ({ createApp: () => appMock }));
        vitest_1.vi.doMock('../config/logger', () => ({ logger: loggerMock }));
        vitest_1.vi.doMock('../lib/minio', () => ({ ensureBucket }));
        vitest_1.vi.doMock('../lib/prisma', () => ({
            prisma: { $disconnect: disconnect },
        }));
        vitest_1.vi.resetModules();
        await Promise.resolve().then(() => __importStar(require('../server')));
        (0, vitest_1.expect)(ensureBucket).toHaveBeenCalledOnce();
        (0, vitest_1.expect)(listenMock).toHaveBeenCalledOnce();
        (0, vitest_1.expect)(onSpy).toHaveBeenCalled();
        (0, vitest_1.expect)(onHandlers.has('SIGINT')).toBe(true);
        (0, vitest_1.expect)(onHandlers.has('SIGTERM')).toBe(true);
        const sigint = onHandlers.get('SIGINT');
        sigint();
        (0, vitest_1.expect)(serverMock.close).toHaveBeenCalledOnce();
        (0, vitest_1.expect)(closeCbHolders.length).toBe(1);
        closeCbHolders[0]();
        await vitest_1.vi.runAllTimersAsync();
        (0, vitest_1.expect)(disconnect).toHaveBeenCalledOnce();
        await vitest_1.vi.advanceTimersByTimeAsync(60);
        (0, vitest_1.expect)(exitSpy).toHaveBeenCalledWith(0);
    });
    (0, vitest_1.it)('start() catch -> fatal + exit(1)', async () => {
        const loggerMock = {
            fatal: vitest_1.vi.fn(),
            info: vitest_1.vi.fn(),
            error: vitest_1.vi.fn(),
            warn: vitest_1.vi.fn(),
            debug: vitest_1.vi.fn(),
            trace: vitest_1.vi.fn(),
        };
        const exitSpy = vitest_1.vi.spyOn(process, 'exit').mockImplementation(((code) => {
            return undefined;
        }));
        vitest_1.vi.doMock('../app', () => ({ createApp: () => ({ listen: vitest_1.vi.fn() }) }));
        vitest_1.vi.doMock('../config/logger', () => ({ logger: loggerMock }));
        vitest_1.vi.doMock('../lib/minio', () => ({
            ensureBucket: vitest_1.vi.fn().mockRejectedValue(new Error('minio down')),
        }));
        vitest_1.vi.doMock('../lib/prisma', () => ({
            prisma: { $disconnect: vitest_1.vi.fn() },
        }));
        vitest_1.vi.resetModules();
        await Promise.resolve().then(() => __importStar(require('../server')));
        (0, vitest_1.expect)(loggerMock.fatal).toHaveBeenCalled();
        (0, vitest_1.expect)(exitSpy).toHaveBeenCalledWith(1);
    });
});
