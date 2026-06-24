import { z } from 'zod';

export const uuidParamsSchema = z.object({ id: z.string().uuid() });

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
