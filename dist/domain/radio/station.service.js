"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureStationOwner = ensureStationOwner;
exports.listStations = listStations;
exports.getPublicStationBySlug = getPublicStationBySlug;
exports.createStation = createStation;
exports.updateStation = updateStation;
exports.deleteStation = deleteStation;
exports.createPlaylist = createPlaylist;
exports.listPlaylists = listPlaylists;
exports.updatePlaylist = updatePlaylist;
exports.deletePlaylist = deletePlaylist;
exports.uploadPlaylistItem = uploadPlaylistItem;
exports.reorderPlaylistItems = reorderPlaylistItems;
exports.setDailySchedule = setDailySchedule;
exports.getDailySchedule = getDailySchedule;
exports.setActivePlaylist = setActivePlaylist;
exports.startStation = startStation;
exports.stopStation = stopStation;
exports.skipStation = skipStation;
exports.applyScheduleIfOnAir = applyScheduleIfOnAir;
exports.refillQueue = refillQueue;
exports.reconcileOnAirStations = reconcileOnAirStations;
exports.reconcileDailySchedules = reconcileDailySchedules;
const crypto_1 = require("crypto");
const prisma_1 = require("../../lib/prisma");
const env_1 = require("../../config/env");
const ApiError_1 = require("../../http/errors/ApiError");
const engine_client_1 = require("./engine.client");
const keyBuilder_1 = require("../../storage/media/keyBuilder");
const audio_service_1 = require("../../storage/media/audio.service");
const stationModel = prisma_1.prisma.station;
function slugify(value) {
    const base = value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9а-яё]+/gi, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/[а-яё]/gi, (ch) => {
        const map = {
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
async function uniqueSlug(name, requested, excludeId) {
    const base = slugify(requested ?? name).slice(0, 70);
    for (let i = 0; i < 100; i++) {
        const candidate = i === 0 ? base : `${base}-${i + 1}`;
        const existing = await stationModel.findUnique({
            where: { slug: candidate },
            select: { id: true },
        });
        if (!existing || existing.id === excludeId)
            return candidate;
    }
    return `${base}-${(0, crypto_1.randomUUID)().slice(0, 8)}`;
}
function publicStreamUrl(station) {
    return `${env_1.env.PUBLIC_STREAM_BASE_URL.replace(/\/$/, '')}/live/${station.slug}`;
}
function engineMount(stationId) {
    return `/stations/${stationId}.mp3`;
}
const defaultTransitionDefaults = {
    type: 'crossfade',
    durationMs: 2500,
    curve: 'equal_power',
};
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
function jsonOrDefault(value, fallback) {
    if (value && typeof value === 'object')
        return value;
    return fallback;
}
async function ensureStationOwner(stationId, userId) {
    const station = await prisma_1.prisma.station.findFirst({
        where: { id: stationId, ownerId: userId, deletedAt: null },
    });
    if (!station)
        throw (0, ApiError_1.apiError)(404, 'STATION_NOT_FOUND', 'Station not found');
    return station;
}
async function ensurePlaylistOwner(playlistId, userId) {
    const playlist = await prisma_1.prisma.playlist.findFirst({
        where: {
            id: playlistId,
            deletedAt: null,
            station: { ownerId: userId, deletedAt: null },
        },
        include: { station: true },
    });
    if (!playlist) {
        throw (0, ApiError_1.apiError)(404, 'PLAYLIST_NOT_FOUND', 'Playlist not found');
    }
    return playlist;
}
async function listStations(userId) {
    return prisma_1.prisma.station.findMany({
        where: { ownerId: userId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: { activePlaylist: true },
    });
}
async function getPublicStationBySlug(slug) {
    const station = await prisma_1.prisma.station.findFirst({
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
    if (!station)
        throw (0, ApiError_1.apiError)(404, 'STATION_NOT_FOUND', 'Station not found');
    return station;
}
async function createStation(userId, input) {
    const count = await prisma_1.prisma.station.count({
        where: { ownerId: userId, deletedAt: null },
    });
    if (count >= env_1.env.STATION_LIMIT_PER_USER) {
        throw (0, ApiError_1.apiError)(403, 'STATION_LIMIT_EXCEEDED', 'Station limit exceeded', {
            limit: env_1.env.STATION_LIMIT_PER_USER,
        });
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
            transitionDefaults: input.transitionDefaults ?? defaultTransitionDefaults,
            announcementProfile: input.announcementProfile ?? defaultAnnouncementProfile,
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
async function updateStation(userId, stationId, input) {
    const station = await ensureStationOwner(stationId, userId);
    const slug = input.slug || input.name
        ? await uniqueSlug(input.name ?? station.name, input.slug, station.id)
        : station.slug;
    const updated = await stationModel.update({
        where: { id: station.id },
        data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined
                ? { description: input.description ?? null }
                : {}),
            ...(input.genre !== undefined ? { genre: input.genre ?? null } : {}),
            ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
            ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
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
async function deleteStation(userId, stationId) {
    const station = await ensureStationOwner(stationId, userId);
    await stationModel.update({
        where: { id: station.id },
        data: { deletedAt: new Date(), desiredState: 'stopped' },
    });
    await engine_client_1.radioEngine.deleteStation(station.id).catch(() => undefined);
}
async function createPlaylist(userId, stationId, input) {
    await ensureStationOwner(stationId, userId);
    return prisma_1.prisma.playlist.create({
        data: {
            stationId,
            name: input.name,
            description: input.description ?? null,
        },
        include: { items: { orderBy: { position: 'asc' } } },
    });
}
async function listPlaylists(userId, stationId) {
    await ensureStationOwner(stationId, userId);
    return prisma_1.prisma.playlist.findMany({
        where: { stationId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: { items: { orderBy: { position: 'asc' } } },
    });
}
async function updatePlaylist(userId, playlistId, input) {
    const playlist = await ensurePlaylistOwner(playlistId, userId);
    return prisma_1.prisma.playlist.update({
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
async function deletePlaylist(userId, playlistId) {
    const playlist = await ensurePlaylistOwner(playlistId, userId);
    await prisma_1.prisma.playlist.update({
        where: { id: playlist.id },
        data: { deletedAt: new Date() },
    });
}
async function uploadPlaylistItem(params) {
    const playlist = await ensurePlaylistOwner(params.playlistId, params.userId);
    const nextPosition = (await prisma_1.prisma.playlistItem.count({
        where: { playlistId: params.playlistId },
    })) + 1;
    const itemId = (0, crypto_1.randomUUID)();
    const objectKey = (0, keyBuilder_1.buildPlaylistItemKey)({
        stationId: playlist.stationId,
        playlistId: playlist.id,
        itemId,
        filename: params.file.originalname,
    });
    const uploaded = await (0, audio_service_1.uploadAudioObject)({ file: params.file, objectKey });
    const item = await prisma_1.prisma.playlistItem.create({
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
async function reorderPlaylistItems(userId, playlistId, itemIds) {
    const playlist = await ensurePlaylistOwner(playlistId, userId);
    const existing = await prisma_1.prisma.playlistItem.findMany({
        where: { playlistId },
        select: { id: true },
    });
    const existingIds = new Set(existing.map((i) => i.id));
    if (itemIds.length !== existing.length ||
        itemIds.some((id) => !existingIds.has(id))) {
        throw (0, ApiError_1.apiError)(400, 'INVALID_ITEM_ORDER', 'Item list must include every item');
    }
    await prisma_1.prisma.$transaction(itemIds.map((id, index) => prisma_1.prisma.playlistItem.update({
        where: { id },
        data: { position: index + 1 },
    })));
    await refillIfActive(playlist.stationId);
}
async function setDailySchedule(userId, stationId, slots) {
    await ensureStationOwner(stationId, userId);
    const playlistIds = Array.from(new Set(slots.map((s) => s.playlistId)));
    const count = await prisma_1.prisma.playlist.count({
        where: { id: { in: playlistIds }, stationId, deletedAt: null },
    });
    if (count !== playlistIds.length) {
        throw (0, ApiError_1.apiError)(400, 'INVALID_SCHEDULE', 'All playlists must belong to station');
    }
    await prisma_1.prisma.$transaction([
        prisma_1.prisma.dailyScheduleSlot.deleteMany({ where: { stationId } }),
        ...slots.map((slot) => prisma_1.prisma.dailyScheduleSlot.create({
            data: {
                stationId,
                playlistId: slot.playlistId,
                startMinute: slot.startMinute,
                label: slot.label ?? null,
            },
        })),
    ]);
    await applyScheduleIfOnAir(stationId);
    await refillIfActive(stationId);
    return getDailySchedule(userId, stationId);
}
async function getDailySchedule(userId, stationId) {
    await ensureStationOwner(stationId, userId);
    return prisma_1.prisma.dailyScheduleSlot.findMany({
        where: { stationId },
        orderBy: { startMinute: 'asc' },
        include: { playlist: true },
    });
}
async function setActivePlaylist(userId, stationId, playlistId, switchMode) {
    const station = await ensureStationOwner(stationId, userId);
    const playlist = await prisma_1.prisma.playlist.findFirst({
        where: { id: playlistId, stationId, deletedAt: null },
    });
    if (!playlist)
        throw (0, ApiError_1.apiError)(404, 'PLAYLIST_NOT_FOUND', 'Playlist not found');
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
        if (switchMode === 'immediate')
            await engine_client_1.radioEngine.skip(updated.id);
    }
    return updated;
}
async function startStation(userId, stationId) {
    const station = await ensureStationOwner(stationId, userId);
    const playlistId = (await resolveScheduledPlaylist(station.id)) ?? station.activePlaylistId;
    if (!playlistId) {
        throw (0, ApiError_1.apiError)(400, 'NO_ACTIVE_PLAYLIST', 'Select playlist before start');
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
    await engine_client_1.radioEngine.play(station.id);
    return stationModel.findUnique({ where: { id: station.id } });
}
async function stopStation(userId, stationId) {
    const station = await ensureStationOwner(stationId, userId);
    await stationModel.update({
        where: { id: station.id },
        data: { desiredState: 'stopped' },
    });
    await engine_client_1.radioEngine.stop(station.id);
}
async function skipStation(userId, stationId) {
    const station = await ensureStationOwner(stationId, userId);
    await engine_client_1.radioEngine.skip(station.id);
}
async function upsertEngineStation(stationId) {
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (!station || station.deletedAt)
        return;
    await engine_client_1.radioEngine.upsertStation(station.id, {
        name: station.name,
        description: station.description,
        genre: station.genre,
        public: station.isPublic,
        mount: engineMount(station.id),
        transitionDefaults: jsonOrDefault(station.transitionDefaults, defaultTransitionDefaults),
        announcementProfile: jsonOrDefault(station.announcementProfile, defaultAnnouncementProfile),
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
function currentMinuteInTimezone(timezone) {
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
async function resolveScheduledPlaylist(stationId) {
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (!station)
        return null;
    const slots = await prisma_1.prisma.dailyScheduleSlot.findMany({
        where: { stationId },
        orderBy: { startMinute: 'asc' },
    });
    if (!slots.length)
        return null;
    const nowMinute = currentMinuteInTimezone(station.timezone);
    return ([...slots].reverse().find((slot) => slot.startMinute <= nowMinute) ??
        slots[slots.length - 1]).playlistId;
}
async function applyScheduleIfOnAir(stationId) {
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (!station || station.desiredState !== 'on_air')
        return;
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
async function buildQueue(stationId) {
    const station = await stationModel.findUnique({
        where: { id: stationId },
        include: {
            activePlaylist: {
                include: { items: { orderBy: { position: 'asc' } } },
            },
        },
    });
    if (!station?.activePlaylist?.items.length)
        return [];
    const items = [...station.activePlaylist.items];
    let selected = items;
    if (station.playbackMode === 'shuffle') {
        selected = items.sort(() => Math.random() - 0.5);
    }
    else {
        const cursor = typeof station.shuffleCursor === 'object' &&
            station.shuffleCursor !== null &&
            'nextIndex' in station.shuffleCursor
            ? Number(station.shuffleCursor.nextIndex)
            : 0;
        selected = Array.from({ length: Math.min(5, items.length) }, (_, i) => {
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
async function refillQueue(stationId) {
    await applyScheduleIfOnAir(stationId);
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (!station || station.desiredState !== 'on_air')
        return;
    const tracks = await buildQueue(stationId);
    const revision = station.queueRevision + 1;
    await engine_client_1.radioEngine.replaceQueue({ stationId, revision, tracks });
    await stationModel.update({
        where: { id: stationId },
        data: { queueRevision: revision },
    });
}
async function refillIfActive(stationId) {
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (station?.desiredState === 'on_air')
        await refillQueue(stationId);
}
async function reconcileOnAirStations() {
    const stations = await prisma_1.prisma.station.findMany({
        where: { desiredState: 'on_air', deletedAt: null },
        select: { id: true },
    });
    for (const station of stations) {
        await upsertEngineStation(station.id);
        await refillQueue(station.id);
        await engine_client_1.radioEngine.play(station.id);
    }
}
async function reconcileDailySchedules() {
    const stations = await prisma_1.prisma.station.findMany({
        where: { desiredState: 'on_air', deletedAt: null },
        select: { id: true },
    });
    for (const station of stations) {
        const changed = await applyScheduleIfOnAir(station.id);
        if (changed)
            await refillQueue(station.id);
    }
}
