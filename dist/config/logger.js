"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.httpLogger = exports.logger = void 0;
const pino_1 = __importDefault(require("pino"));
const env_1 = require("./env");
const node_fs_1 = require("node:fs");
const rfs = require('rotating-file-stream');
let pinoPretty;
try {
    pinoPretty = require('pino-pretty');
}
catch {
    pinoPretty = null;
}
function ensureLogDir(dir) {
    try {
        (0, node_fs_1.mkdirSync)(dir, { recursive: true });
    }
    catch { }
}
function fileStream(basename) {
    ensureLogDir(env_1.env.LOG_DIR);
    const interval = env_1.env.LOG_ROTATE_INTERVAL;
    const size = env_1.env.LOG_ROTATE_SIZE;
    return rfs.createStream(basename, {
        path: env_1.env.LOG_DIR,
        interval: interval,
        size,
        maxFiles: env_1.env.LOG_MAX_FILES,
        compress: 'gzip',
    });
}
function toStreamLevel(level) {
    if (level === 'silent')
        return undefined;
    return level;
}
function buildConsoleStream() {
    const isDev = env_1.env.NODE_ENV === 'development';
    if (isDev && pinoPretty) {
        return pinoPretty({
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
            singleLine: true,
        });
    }
    return process.stdout;
}
const baseOptions = {
    level: env_1.env.LOG_LEVEL,
    base: undefined,
    timestamp: pino_1.default.stdTimeFunctions.isoTime,
    redact: {
        paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.headers["set-cookie"]',
            'headers.authorization',
            'headers.cookie',
            'headers["set-cookie"]',
        ],
        censor: '[REDACTED]',
        remove: false,
    },
};
function buildAppLoggerStreams() {
    const streams = [];
    const level = toStreamLevel(env_1.env.LOG_LEVEL);
    if (!level)
        return streams;
    // console
    streams.push({ level, stream: buildConsoleStream() });
    if (env_1.env.LOG_TO_FILE === 'true' && env_1.env.NODE_ENV !== 'test') {
        // app.log: all app logs
        streams.push({ level, stream: fileStream(env_1.env.LOG_APP_FILE_BASENAME) });
        // error.log: warn+
        streams.push({
            level: 'warn',
            stream: fileStream(env_1.env.LOG_ERROR_FILE_BASENAME),
        });
    }
    return streams;
}
function buildHttpLoggerStreams() {
    const streams = [];
    const level = toStreamLevel(env_1.env.LOG_LEVEL);
    if (!level)
        return streams;
    // console
    streams.push({ level, stream: buildConsoleStream() });
    if (env_1.env.LOG_TO_FILE === 'true' && env_1.env.NODE_ENV !== 'test') {
        // access.log: all requests
        streams.push({
            level,
            stream: fileStream(env_1.env.LOG_ACCESS_FILE_BASENAME),
        });
        // error.log: warn+ requests (4xx/5xx)
        streams.push({
            level: 'warn',
            stream: fileStream(env_1.env.LOG_ERROR_FILE_BASENAME),
        });
    }
    return streams;
}
const appStreams = buildAppLoggerStreams();
exports.logger = appStreams.length > 0
    ? (0, pino_1.default)(baseOptions, pino_1.default.multistream(appStreams))
    : (0, pino_1.default)(baseOptions);
const httpStreams = buildHttpLoggerStreams();
exports.httpLogger = httpStreams.length > 0
    ? (0, pino_1.default)(baseOptions, pino_1.default.multistream(httpStreams))
    : (0, pino_1.default)(baseOptions);
