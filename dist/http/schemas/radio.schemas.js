"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAudioAnnouncementSchema = exports.createTtsAnnouncementSchema = exports.putDailyScheduleSchema = exports.dailyScheduleSlotSchema = exports.setActivePlaylistSchema = exports.reorderPlaylistItemsSchema = exports.uploadPlaylistItemSchema = exports.updatePlaylistSchema = exports.createPlaylistSchema = exports.updateStationSchema = exports.createStationSchema = exports.uuidParamsSchema = void 0;
const zod_1 = require("zod");
exports.uuidParamsSchema = zod_1.z.object({ id: zod_1.z.string().uuid() });
const transitionSchema = zod_1.z.object({
    type: zod_1.z.enum(['cut', 'fade', 'crossfade']).default('crossfade'),
    durationMs: zod_1.z.number().int().min(0).max(30000).default(2500),
    curve: zod_1.z.string().trim().min(1).max(80).default('equal_power'),
});
const bandProfileSchema = zod_1.z.object({
    enabled: zod_1.z.boolean().default(false),
    gainDb: zod_1.z.number().min(-60).max(12).default(0),
});
const announcementProfileSchema = zod_1.z.object({
    musicGainDb: zod_1.z.number().min(-60).max(12).default(-12),
    announcementGainDb: zod_1.z.number().min(-60).max(12).default(0),
    attackMs: zod_1.z.number().int().min(1).max(10000).default(180),
    releaseMs: zod_1.z.number().int().min(1).max(10000).default(450),
    lowCutHz: zod_1.z.number().positive().max(24000).default(250),
    highCutHz: zod_1.z.number().positive().max(24000).default(3500),
    low: bandProfileSchema.default({ enabled: false, gainDb: 0 }),
    mid: bandProfileSchema.default({ enabled: false, gainDb: 0 }),
    high: bandProfileSchema.default({ enabled: false, gainDb: 0 }),
    limiterThresholdDb: zod_1.z.number().min(-20).max(0).default(-1),
});
exports.createStationSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(1).max(120),
    slug: zod_1.z
        .string()
        .trim()
        .regex(/^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/)
        .optional(),
    description: zod_1.z.string().trim().max(500).optional(),
    genre: zod_1.z.string().trim().max(80).optional(),
    timezone: zod_1.z.string().trim().min(1).max(80).default('Europe/Moscow'),
    isPublic: zod_1.z.boolean().default(true),
    playbackMode: zod_1.z.enum(['sequential', 'shuffle']).default('sequential'),
    output: zod_1.z
        .object({ bitrateKbps: zod_1.z.number().int().min(64).max(320).default(192) })
        .default({ bitrateKbps: 192 }),
    transitionDefaults: transitionSchema.default({
        type: 'crossfade',
        durationMs: 2500,
        curve: 'equal_power',
    }),
    announcementProfile: announcementProfileSchema.default({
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
    }),
});
exports.updateStationSchema = exports.createStationSchema.partial();
exports.createPlaylistSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(1).max(120),
    description: zod_1.z.string().trim().max(500).optional(),
});
exports.updatePlaylistSchema = exports.createPlaylistSchema.partial();
exports.uploadPlaylistItemSchema = zod_1.z.object({
    title: zod_1.z.string().trim().max(200).optional(),
    artist: zod_1.z.string().trim().max(200).optional(),
});
exports.reorderPlaylistItemsSchema = zod_1.z.object({
    itemIds: zod_1.z.array(zod_1.z.string().uuid()).min(1),
});
exports.setActivePlaylistSchema = zod_1.z.object({
    playlistId: zod_1.z.string().uuid(),
    switchMode: zod_1.z.enum(['after_current', 'immediate']),
});
exports.dailyScheduleSlotSchema = zod_1.z.object({
    playlistId: zod_1.z.string().uuid(),
    startMinute: zod_1.z.number().int().min(0).max(1439),
    label: zod_1.z.string().trim().max(80).optional(),
});
exports.putDailyScheduleSchema = zod_1.z.object({
    slots: zod_1.z.array(exports.dailyScheduleSlotSchema).max(24),
});
exports.createTtsAnnouncementSchema = zod_1.z.object({
    text: zod_1.z.string().trim().min(1).max(2000),
    voiceId: zod_1.z.string().trim().min(1).max(120),
    title: zod_1.z.string().trim().max(200).optional(),
});
exports.createAudioAnnouncementSchema = zod_1.z.object({
    title: zod_1.z.string().trim().max(200).optional(),
});
