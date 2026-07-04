import { describe, expect, it } from 'vitest';

import { toEngineTrackPayload } from '../../domain/radio/engine.client';

describe('domain/radio/engine.client', () => {
    it('serializes queue tracks with only fields accepted by radio-engine', () => {
        const payload = toEngineTrackPayload({
            itemId: 'item-1',
            media: {
                bucket: 'oncast-media',
                objectKey: 'stations/s1/track.mp3',
                versionId: 'v1',
            },
            title: 'Track title',
            artist: 'Artist',
            metadata: {
                stationId: 's1',
                playlistId: 'p1',
                durationMs: '120000',
            },
            transitionIn: { type: 'crossfade', durationMs: 2500 },
            durationMs: 120000,
        } as any);

        expect(payload).toEqual({
            itemId: 'item-1',
            media: {
                bucket: 'oncast-media',
                objectKey: 'stations/s1/track.mp3',
                versionId: 'v1',
            },
            title: 'Track title',
            artist: 'Artist',
            metadata: {
                stationId: 's1',
                playlistId: 'p1',
                durationMs: '120000',
            },
            transitionIn: { type: 'crossfade', durationMs: 2500 },
        });
        expect(payload).not.toHaveProperty('durationMs');
    });
});
