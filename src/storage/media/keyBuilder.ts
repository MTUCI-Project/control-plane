import path from 'path';

function safePart(value: string) {
    return value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);
}

export function safeExtension(filename?: string, fallback = 'bin') {
    const ext = filename ? path.extname(filename).replace('.', '') : '';
    return (ext || fallback).replace(/[^a-z0-9]/gi, '').toLowerCase();
}

export function buildPlaylistItemKey(params: {
    stationId: string;
    playlistId: string;
    itemId: string;
    filename?: string;
}) {
    const ext = safeExtension(params.filename, 'audio');
    return `stations/${safePart(params.stationId)}/playlists/${safePart(
        params.playlistId,
    )}/items/${safePart(params.itemId)}.${ext}`;
}

export function buildAnnouncementKey(params: {
    stationId: string;
    jobId: string;
    filename?: string;
}) {
    const ext = safeExtension(params.filename, 'audio');
    return `stations/${safePart(params.stationId)}/announcements/${safePart(
        params.jobId,
    )}.${ext}`;
}

export function buildTtsOutputKey(params: { stationId: string; jobId: string }) {
    return `stations/${safePart(params.stationId)}/tts/${safePart(
        params.jobId,
    )}.mp3`;
}

// Backward-compatible helpers kept for older tests/imports.
export function buildOriginalKey(hash: string, ext?: string) {
    const safeExt = ext ? ext.replace(/[^a-z0-9]/gi, '').toLowerCase() : '';
    return safeExt ? `original/${hash}.${safeExt}` : `original/${hash}`;
}

export function buildPreviewKey(hash: string, ext = 'webp') {
    return `preview/${hash}.${ext}`;
}
