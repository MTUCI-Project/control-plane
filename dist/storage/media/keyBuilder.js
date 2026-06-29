"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.safeExtension = safeExtension;
exports.buildPlaylistItemKey = buildPlaylistItemKey;
exports.buildAnnouncementKey = buildAnnouncementKey;
exports.buildTtsOutputKey = buildTtsOutputKey;
exports.buildOriginalKey = buildOriginalKey;
exports.buildPreviewKey = buildPreviewKey;
const path_1 = __importDefault(require("path"));
function safePart(value) {
    return value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);
}
function safeExtension(filename, fallback = 'bin') {
    const ext = filename ? path_1.default.extname(filename).replace('.', '') : '';
    return (ext || fallback).replace(/[^a-z0-9]/gi, '').toLowerCase();
}
function buildPlaylistItemKey(params) {
    const ext = safeExtension(params.filename, 'audio');
    return `stations/${safePart(params.stationId)}/playlists/${safePart(params.playlistId)}/items/${safePart(params.itemId)}.${ext}`;
}
function buildAnnouncementKey(params) {
    const ext = safeExtension(params.filename, 'audio');
    return `stations/${safePart(params.stationId)}/announcements/${safePart(params.jobId)}.${ext}`;
}
function buildTtsOutputKey(params) {
    return `stations/${safePart(params.stationId)}/tts/${safePart(params.jobId)}.mp3`;
}
// Backward-compatible helpers kept for older tests/imports.
function buildOriginalKey(hash, ext) {
    const safeExt = ext ? ext.replace(/[^a-z0-9]/gi, '').toLowerCase() : '';
    return safeExt ? `original/${hash}.${safeExt}` : `original/${hash}`;
}
function buildPreviewKey(hash, ext = 'webp') {
    return `preview/${hash}.${ext}`;
}
