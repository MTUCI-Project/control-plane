import { randomUUID } from 'crypto';
import { prisma } from '../../lib/prisma';
import { env } from '../../config/env';
import { apiError } from '../../http/errors/ApiError';
import { radioEngine, type EngineTrack } from './engine.client';
import { buildPlaylistItemKey } from '../../storage/media/keyBuilder';
import { uploadAudioObject } from '../../storage/media/audio.service';

const stationModel = prisma.station as any;

function slugify(value: string) {
    const base = value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9а-яё]+/gi, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/[а-яё]/gi, (ch) => {
            const map: Record<string, string> = {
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
            return map[ch.toLowerCase()] ?? '';
        })
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return base || 'station';
}

async function uniqueSlug(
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

function publicStreamUrl(station: { id: string }) {
    return `${env.PUBLIC_STREAM_BASE_URL.replace(/\/$/, '')}/stations/${station.id}.mp3`;
}

function engineMount(stationId: string) {
    return `/stations/${stationId}.mp3`;
}

const defaultTransitionDefaults = {
    type: 'crossfade',
    durationMs: 2500,
    curve: 'equal_power',
} as const;

const defaultAnnouncementProfile = {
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

function jsonOrDefault<T>(value: unknown, fallback: T): T {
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

async function ensurePlaylistOwner(playlistId: string, userId: string) {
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

export async function listStations(userId: string) {
    return prisma.station.findMany({
        where: { ownerId: userId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: { activePlaylist: true },
    });
}

export async function getPublicStationBySlug(slug: string) {
    const station = await prisma.station.findFirst({
        where: { slug, deletedAt: null, isPublic: true },
        select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            genre: true,
            desiredState: true,
            streamUrl: true,
            runtimeSnapshot: true,
        },
    });
    if (!station) throw apiError(404, 'STATION_NOT_FOUND', 'Station not found');
    return station;
}

export async function getStationRuntime(userId: string, stationId: string) {
    const station = await ensureStationOwner(stationId, userId);

    return {
        desiredState: station.desiredState,
        runtime:
            typeof station.runtimeSnapshot === 'object'
                ? station.runtimeSnapshot
                : {},
    };
}

export async function createStation(userId: string, input: any) {
    const count = await prisma.station.count({
        where: { ownerId: userId, deletedAt: null },
    });
    if (count >= env.STATION_LIMIT_PER_USER) {
        throw apiError(
            403,
            'STATION_LIMIT_EXCEEDED',
            'Station limit exceeded',
            {
                limit: env.STATION_LIMIT_PER_USER,
            },
        );
    }
    const slug = await uniqueSlug(input.name, input.slug);
    const station = await stationModel.create({
        data: {
            ownerId: userId,
            name: input.name,
            slug,
            description: input.description ?? null,
            genre: input.genre ?? null,
            timezone: input.timezone ?? 'Europe/Moscow',
            isPublic: input.isPublic ?? true,
            playbackMode: input.playbackMode ?? 'sequential',
            outputBitrateKbps: input.output?.bitrateKbps ?? 192,
            transitionDefaults:
                input.transitionDefaults ?? defaultTransitionDefaults,
            announcementProfile:
                input.announcementProfile ?? defaultAnnouncementProfile,
            mount: undefined,
        },
    });
    return stationModel.update({
        where: { id: station.id },
        data: {
            mount: engineMount(station.id),
            streamUrl: publicStreamUrl(station),
        },
    });
}

export async function updateStation(
    userId: string,
    stationId: string,
    input: any,
) {
    const station = await ensureStationOwner(stationId, userId);
    const slug =
        input.slug || input.name
            ? await uniqueSlug(
                  input.name ?? station.name,
                  input.slug,
                  station.id,
              )
            : station.slug;
    const updated = await stationModel.update({
        where: { id: station.id },
        data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined
                ? { description: input.description ?? null }
                : {}),
            ...(input.genre !== undefined
                ? { genre: input.genre ?? null }
                : {}),
            ...(input.timezone !== undefined
                ? { timezone: input.timezone }
                : {}),
            ...(input.isPublic !== undefined
                ? { isPublic: input.isPublic }
                : {}),
            ...(input.playbackMode !== undefined
                ? { playbackMode: input.playbackMode }
                : {}),
            ...(input.output?.bitrateKbps !== undefined
                ? { outputBitrateKbps: input.output.bitrateKbps }
                : {}),
            ...(input.transitionDefaults !== undefined
                ? { transitionDefaults: input.transitionDefaults }
                : {}),
            ...(input.announcementProfile !== undefined
                ? { announcementProfile: input.announcementProfile }
                : {}),
            slug,
        },
    });
    await stationModel.update({
        where: { id: updated.id },
        data: { streamUrl: publicStreamUrl(updated) },
    });
    if (updated.desiredState === 'on_air') {
        await upsertEngineStation(updated.id);
    }
    return updated;
}

export async function deleteStation(userId: string, stationId: string) {
    const station = await ensureStationOwner(stationId, userId);
    await stationModel.update({
        where: { id: station.id },
        data: { deletedAt: new Date(), desiredState: 'stopped' },
    });
    await radioEngine.deleteStation(station.id).catch(() => undefined);
}

export async function createPlaylist(
    userId: string,
    stationId: string,
    input: any,
) {
    await ensureStationOwner(stationId, userId);
    return prisma.playlist.create({
        data: {
            stationId,
            name: input.name,
            description: input.description ?? null,
        },
        include: { items: { orderBy: { position: 'asc' } } },
    });
}

export async function listPlaylists(userId: string, stationId: string) {
    await ensureStationOwner(stationId, userId);
    return prisma.playlist.findMany({
        where: { stationId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: { items: { orderBy: { position: 'asc' } } },
    });
}

export async function updatePlaylist(
    userId: string,
    playlistId: string,
    input: any,
) {
    const playlist = await ensurePlaylistOwner(playlistId, userId);
    return prisma.playlist.update({
        where: { id: playlist.id },
        data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined
                ? { description: input.description ?? null }
                : {}),
        },
        include: { items: { orderBy: { position: 'asc' } } },
    });
}

export async function deletePlaylist(userId: string, playlistId: string) {
    const playlist = await ensurePlaylistOwner(playlistId, userId);
    await prisma.playlist.update({
        where: { id: playlist.id },
        data: { deletedAt: new Date() },
    });
}

export async function uploadPlaylistItem(params: {
    userId: string;
    playlistId: string;
    file: Express.Multer.File;
    title?: string;
    artist?: string;
}) {
    const playlist = await ensurePlaylistOwner(
        params.playlistId,
        params.userId,
    );
    const nextPosition =
        (await prisma.playlistItem.count({
            where: { playlistId: params.playlistId },
        })) + 1;
    const itemId = randomUUID();
    const objectKey = buildPlaylistItemKey({
        stationId: playlist.stationId,
        playlistId: playlist.id,
        itemId,
        filename: params.file.originalname,
    });
    const uploaded = await uploadAudioObject({ file: params.file, objectKey });
    const item = await prisma.playlistItem.create({
        data: {
            id: itemId,
            playlistId: playlist.id,
            position: nextPosition,
            title: params.title ?? params.file.originalname,
            artist: params.artist ?? null,
            bucket: uploaded.bucket,
            objectKey: uploaded.objectKey,
            mimeType: uploaded.mimeType,
            sizeBytes: uploaded.sizeBytes,
            durationMs: uploaded.durationMs,
        },
    });
    await refillIfActive(playlist.stationId);
    return item;
}

export async function reorderPlaylistItems(
    userId: string,
    playlistId: string,
    itemIds: string[],
) {
    const playlist = await ensurePlaylistOwner(playlistId, userId);
    const existing = await prisma.playlistItem.findMany({
        where: { playlistId },
        select: { id: true },
    });
    const existingIds = new Set(existing.map((i) => i.id));
    if (
        itemIds.length !== existing.length ||
        itemIds.some((id) => !existingIds.has(id))
    ) {
        throw apiError(
            400,
            'INVALID_ITEM_ORDER',
            'Item list must include every item',
        );
    }
    await prisma.$transaction(
        itemIds.map((id, index) =>
            prisma.playlistItem.update({
                where: { id },
                data: { position: index + 1 },
            }),
        ),
    );
    await refillIfActive(playlist.stationId);
}

export async function setDailySchedule(
    userId: string,
    stationId: string,
    slots: Array<{ playlistId: string; startMinute: number; label?: string }>,
) {
    await ensureStationOwner(stationId, userId);
    const playlistIds = Array.from(new Set(slots.map((s) => s.playlistId)));
    const count = await prisma.playlist.count({
        where: { id: { in: playlistIds }, stationId, deletedAt: null },
    });
    if (count !== playlistIds.length) {
        throw apiError(
            400,
            'INVALID_SCHEDULE',
            'All playlists must belong to station',
        );
    }
    await prisma.$transaction([
        prisma.dailyScheduleSlot.deleteMany({ where: { stationId } }),
        ...slots.map((slot) =>
            prisma.dailyScheduleSlot.create({
                data: {
                    stationId,
                    playlistId: slot.playlistId,
                    startMinute: slot.startMinute,
                    label: slot.label ?? null,
                },
            }),
        ),
    ]);
    await applyScheduleIfOnAir(stationId);
    await refillIfActive(stationId);
    return getDailySchedule(userId, stationId);
}

export async function getDailySchedule(userId: string, stationId: string) {
    await ensureStationOwner(stationId, userId);
    return prisma.dailyScheduleSlot.findMany({
        where: { stationId },
        orderBy: { startMinute: 'asc' },
        include: { playlist: true },
    });
}

export async function setActivePlaylist(
    userId: string,
    stationId: string,
    playlistId: string,
    switchMode: 'after_current' | 'immediate',
) {
    const station = await ensureStationOwner(stationId, userId);
    const playlist = await prisma.playlist.findFirst({
        where: { id: playlistId, stationId, deletedAt: null },
    });
    if (!playlist)
        throw apiError(404, 'PLAYLIST_NOT_FOUND', 'Playlist not found');
    const updated = await stationModel.update({
        where: { id: station.id },
        data: {
            activePlaylistId: playlist.id,
            pendingPlaylistId: null,
            pendingSwitchMode: null,
            shuffleCursor: null,
        },
    });
    if (updated.desiredState === 'on_air') {
        await refillQueue(updated.id);
        if (switchMode === 'immediate') await radioEngine.skip(updated.id);
    }
    return updated;
}

export async function startStation(userId: string, stationId: string) {
    const station = await ensureStationOwner(stationId, userId);
    const playlistId =
        (await resolveScheduledPlaylist(station.id)) ??
        station.activePlaylistId;
    if (!playlistId) {
        throw apiError(
            400,
            'NO_ACTIVE_PLAYLIST',
            'Select playlist before start',
        );
    }
    await stationModel.update({
        where: { id: station.id },
        data: {
            activePlaylistId: playlistId,
            desiredState: 'on_air',
            shuffleCursor: null,
        },
    });
    await upsertEngineStation(station.id);
    await refillQueue(station.id);
    await radioEngine.play(station.id);
    return stationModel.findUnique({ where: { id: station.id } });
}

export async function stopStation(userId: string, stationId: string) {
    const station = await ensureStationOwner(stationId, userId);
    await stationModel.update({
        where: { id: station.id },
        data: { desiredState: 'stopped' },
    });
    await radioEngine.stop(station.id);
}

export async function skipStation(userId: string, stationId: string) {
    const station = await ensureStationOwner(stationId, userId);
    await radioEngine.skip(station.id);
}

async function upsertEngineStation(stationId: string) {
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (!station || station.deletedAt) return;
    await radioEngine.upsertStation(station.id, {
        name: station.name,
        description: station.description,
        genre: station.genre,
        public: station.isPublic,
        mount: engineMount(station.id),
        transitionDefaults: jsonOrDefault(
            station.transitionDefaults,
            defaultTransitionDefaults,
        ),
        announcementProfile: jsonOrDefault(
            station.announcementProfile,
            defaultAnnouncementProfile,
        ),
        output: { bitrateKbps: station.outputBitrateKbps },
    });
    await stationModel.update({
        where: { id: station.id },
        data: {
            mount: engineMount(station.id),
            streamUrl: publicStreamUrl(station),
        },
    });
}

function currentMinuteInTimezone(timezone: string) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).formatToParts(new Date());
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    return hour * 60 + minute;
}

async function resolveScheduledPlaylist(stationId: string) {
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (!station) return null;
    const slots = await prisma.dailyScheduleSlot.findMany({
        where: { stationId },
        orderBy: { startMinute: 'asc' },
    });
    if (!slots.length) return null;
    const nowMinute = currentMinuteInTimezone(station.timezone);
    return (
        [...slots].reverse().find((slot) => slot.startMinute <= nowMinute) ??
        slots[slots.length - 1]
    ).playlistId;
}

export async function applyScheduleIfOnAir(stationId: string) {
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (!station || station.desiredState !== 'on_air') return;
    const scheduled = await resolveScheduledPlaylist(stationId);
    if (scheduled && scheduled !== station.activePlaylistId) {
        await stationModel.update({
            where: { id: stationId },
            data: { activePlaylistId: scheduled, shuffleCursor: null },
        });
        return true;
    }
    return false;
}

async function buildQueue(stationId: string): Promise<EngineTrack[]> {
    const station = await stationModel.findUnique({
        where: { id: stationId },
        include: {
            activePlaylist: {
                include: { items: { orderBy: { position: 'asc' } } },
            },
        },
    });
    if (!station?.activePlaylist?.items.length) return [];
    const items = [...station.activePlaylist.items];
    let selected: typeof items = [];

    if (station.playbackMode === 'shuffle') {
        // Для shuffle, если треков мало, размножим их перед перемешиванием
        let baseItems = [...items];
        while (baseItems.length < 5) {
            baseItems = baseItems.concat(items);
        }
        selected = baseItems.sort(() => Math.random() - 0.5).slice(0, 5);
    } else {
        const cursor =
            typeof station.shuffleCursor === 'object' &&
            station.shuffleCursor !== null &&
            'nextIndex' in station.shuffleCursor
                ? Number((station.shuffleCursor as any).nextIndex)
                : 0;

        // ИСПРАВЛЕНО: Длина массива ТЕПЕРЬ ВСЕГДА СТРОГО 5 (или больше)
        // Мы убрали Math.min(5, items.length)
        selected = Array.from({ length: 5 }, (_, i) => {
            return items[(cursor + i) % items.length];
        });

        await stationModel.update({
            where: { id: station.id },
            data: {
                shuffleCursor: {
                    nextIndex: (cursor + selected.length) % items.length,
                },
            },
        });
    }

    // Здесь .slice(0, 5) теперь безопасно вернет ровно 5 элементов
    return selected.slice(0, 5).map((item) => ({
        itemId: item.id,
        media: {
            bucket: item.bucket,
            objectKey: item.objectKey,
            versionId: item.versionId,
        },
        title: item.title,
        artist: item.artist,
        metadata: {
            playlistId: station.activePlaylistId ?? '',
            stationId: station.id,
        },
        transitionIn: { type: 'crossfade', durationMs: 2500 },
    }));
}

export async function refillQueue(stationId: string) {
    await applyScheduleIfOnAir(stationId);

    const station = await stationModel.update({
        where: { id: stationId },
        data: { queueRevision: { increment: 1 } },
    });

    console.log(
        'REFILL QUEUE: Current station state is:',
        station?.desiredState,
    );

    if (!station || station.desiredState !== 'on_air') {
        console.log('REFILL QUEUE: Bailed out because station is not on_air');
        return;
    }

    const tracks = await buildQueue(stationId);
    console.log(`REFILL QUEUE: Built ${tracks?.length} tracks for Go engine`);

    if (!tracks || tracks.length === 0) {
        console.log('REFILL QUEUE: No tracks to send! Engine will not start.');
    }

    const revision = station.queueRevision;
    await radioEngine.replaceQueue({ stationId, revision, tracks });
    console.log('REFILL QUEUE: Queue successfully sent to Go engine');
}

async function refillIfActive(stationId: string) {
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (station?.desiredState === 'on_air') await refillQueue(stationId);
}

export async function reconcileOnAirStations() {
    const stations = await prisma.station.findMany({
        where: { desiredState: 'on_air', deletedAt: null },
        select: { id: true },
    });
    for (const station of stations) {
        await upsertEngineStation(station.id);
        await refillQueue(station.id);
        await radioEngine.play(station.id);
    }
}

export async function reconcileDailySchedules() {
    const stations = await prisma.station.findMany({
        where: { desiredState: 'on_air', deletedAt: null },
        select: { id: true },
    });
    for (const station of stations) {
        const changed = await applyScheduleIfOnAir(station.id);
        if (changed) await refillQueue(station.id);
    }
}
