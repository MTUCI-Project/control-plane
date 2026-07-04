import { describe, expect, it } from 'vitest';

import {
    addTrackNextSchema,
    createStationSchema,
    listLibraryTracksQuerySchema,
    reorderPlaylistItemsSchema,
    updateTrackSchema,
} from '../../../http/schemas/radio.schemas';

describe('http/schemas/radio.schemas', () => {
    it('applies station defaults needed by Swagger and controllers', () => {
        const parsed = createStationSchema.parse({ name: 'My Station' });

        expect(parsed.timezone).toBe('Europe/Moscow');
        expect(parsed.isPublic).toBe(true);
        expect(parsed.output.bitrateKbps).toBe(192);
        expect(parsed.playbackMode).toBe('sequential');
    });

    it('validates queue and library contracts', () => {
        const id = '550e8400-e29b-41d4-a716-446655440000';
        expect(addTrackNextSchema.parse({ trackId: id })).toEqual({ trackId: id });
        expect(reorderPlaylistItemsSchema.parse({ itemIds: [id] })).toEqual({ itemIds: [id] });
        expect(listLibraryTracksQuerySchema.parse({ limit: '20', offset: '2' })).toMatchObject({ limit: 20, offset: 2 });
        expect(updateTrackSchema.parse({ title: 'Track', metadata: { mood: 'up' } })).toEqual({ title: 'Track', metadata: { mood: 'up' } });
    });
});
