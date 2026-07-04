import { z } from 'zod';

export const uuidParamsSchema = z.object({ id: z.string().uuid() });

const transitionSchema = z.object({
    type: z.enum(['cut', 'fade', 'crossfade']).default('crossfade'),
    durationMs: z.number().int().min(0).max(30000).default(2500),
    curve: z.string().trim().min(1).max(80).default('equal_power'),
});

const bandProfileSchema = z.object({
    enabled: z.boolean().default(false),
    gainDb: z.number().min(-60).max(12).default(0),
});

const announcementProfileSchema = z.object({
    musicGainDb: z.number().min(-60).max(12).default(-12),
    announcementGainDb: z.number().min(-60).max(12).default(0),
    attackMs: z.number().int().min(1).max(10000).default(180),
    releaseMs: z.number().int().min(1).max(10000).default(450),
    lowCutHz: z.number().positive().max(24000).default(250),
    highCutHz: z.number().positive().max(24000).default(3500),
    low: bandProfileSchema.default({ enabled: false, gainDb: 0 }),
    mid: bandProfileSchema.default({ enabled: false, gainDb: 0 }),
    high: bandProfileSchema.default({ enabled: false, gainDb: 0 }),
    limiterThresholdDb: z.number().min(-20).max(0).default(-1),
});

export const createStationSchema = z.object({
    name: z.string().trim().min(1).max(120),
    slug: z
        .string()
        .trim()
        .regex(/^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/)
        .optional(),
    description: z.string().trim().max(500).optional(),
    genre: z.string().trim().max(80).optional(),
    timezone: z.string().trim().min(1).max(80).default('Europe/Moscow'),
    isPublic: z.boolean().default(true),
    playbackMode: z.enum(['sequential', 'shuffle']).default('sequential'),
    output: z
        .object({ bitrateKbps: z.number().int().min(64).max(320).default(192) })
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

export const updateStationSchema = createStationSchema.partial();

export const createPlaylistSchema = z.object({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(500).optional(),
});

export const updatePlaylistSchema = createPlaylistSchema.partial();

export const uploadPlaylistItemSchema = z.object({
    title: z.string().trim().max(200).optional(),
    artist: z.string().trim().max(200).optional(),
});

export const reorderPlaylistItemsSchema = z.object({
    itemIds: z.array(z.string().uuid()).min(1),
});

export const setActivePlaylistSchema = z.object({
    playlistId: z.string().uuid(),
    switchMode: z.enum(['after_current', 'immediate']),
});

export const dailyScheduleSlotSchema = z.object({
    playlistId: z.string().uuid(),
    startMinute: z.number().int().min(0).max(1439),
    label: z.string().trim().max(80).optional(),
});

export const putDailyScheduleSchema = z.object({
    slots: z.array(dailyScheduleSlotSchema).max(24),
});

export const createTtsAnnouncementSchema = z.object({
    text: z.string().trim().min(1).max(2000),
    voiceId: z.string().trim().min(1).max(120),
    title: z.string().trim().max(200).optional(),
});

export const createAudioAnnouncementSchema = z.object({
    title: z.string().trim().max(200).optional(),
});

export const updateTrackSchema = z.object({
    title: z.string().trim().max(200).optional(),
    artist: z.string().trim().max(200).optional(),
    metadata: z.record(z.any()).optional(),
});

export const listLibraryTracksQuerySchema = z.object({
    stationId: z.string().uuid().optional(),
    playlistId: z.string().uuid().optional(),
    q: z.string().trim().max(120).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().min(0).default(0),
});

export const addTrackNextSchema = z.object({
    trackId: z.string().uuid(),
});
