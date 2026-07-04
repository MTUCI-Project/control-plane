import { randomUUID } from 'crypto';

import { env } from '../../config/env';
import { apiError } from '../../http/errors/ApiError';
import { prisma } from '../../lib/prisma';

export const stationModel = prisma.station as any;

const cyrillicMap: Record<string, string> = {
    а: 'a',
    б: 'b',
    в: 'v',
    г: 'g',
    д: 'd',
    е: 'e',
    ё: 'e',
    ж: 'zh',
    з: 'z',
    и: 'i',
    й: 'y',
    к: 'k',
    л: 'l',
    м: 'm',
    н: 'n',
    о: 'o',
    п: 'p',
    р: 'r',
    с: 's',
    т: 't',
    у: 'u',
    ф: 'f',
    х: 'h',
    ц: 'c',
    ч: 'ch',
    ш: 'sh',
    щ: 'sch',
    ъ: '',
    ы: 'y',
    ь: '',
    э: 'e',
    ю: 'yu',
    я: 'ya',
};

export const defaultTransitionDefaults = {
    type: 'crossfade',
    durationMs: 2500,
    curve: 'equal_power',
} as const;

export const defaultAnnouncementProfile = {
    musicGainDb: -12,
    announcementGainDb: 0,
    attackMs: 180,
    releaseMs: 450,
    lowCutHz: 250,
    highCutHz: 3500,
    low: { enabled: false, gainDb: 0 },
    mid: { enabled: false, gainDb: 0 },
    high: { enabled: false, gainDb: 0 },
    limiterThresholdDb: -1,
};

export function slugify(value: string) {
    const base = value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9а-яё]+/gi, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/[а-яё]/gi, (ch) => cyrillicMap[ch.toLowerCase()] ?? '')
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return base || 'station';
}

export async function uniqueSlug(
    name: string,
    requested?: string,
    excludeId?: string,
) {
    const base = slugify(requested ?? name).slice(0, 70);
    for (let i = 0; i < 100; i++) {
        const candidate = i === 0 ? base : `${base}-${i + 1}`;
        const existing = await stationModel.findUnique({
            where: { slug: candidate },
            select: { id: true },
        });
        if (!existing || existing.id === excludeId) return candidate;
    }
    return `${base}-${randomUUID().slice(0, 8)}`;
}

export function publicStreamUrl(station: { id: string }) {
    return `${env.PUBLIC_STREAM_BASE_URL.replace(/\/$/, '')}/stations/${station.id}.mp3`;
}

export function engineMount(stationId: string) {
    return `/stations/${stationId}.mp3`;
}

export function jsonOrDefault<T>(value: unknown, fallback: T): T {
    if (value && typeof value === 'object') return value as T;
    return fallback;
}

export async function ensureStationOwner(stationId: string, userId: string) {
    const station = await prisma.station.findFirst({
        where: { id: stationId, ownerId: userId, deletedAt: null },
    });
    if (!station) throw apiError(404, 'STATION_NOT_FOUND', 'Station not found');
    return station;
}

export async function ensurePlaylistOwner(playlistId: string, userId: string) {
    const playlist = await prisma.playlist.findFirst({
        where: {
            id: playlistId,
            deletedAt: null,
            station: { ownerId: userId, deletedAt: null },
        },
        include: { station: true },
    });
    if (!playlist) {
        throw apiError(404, 'PLAYLIST_NOT_FOUND', 'Playlist not found');
    }
    return playlist;
}
