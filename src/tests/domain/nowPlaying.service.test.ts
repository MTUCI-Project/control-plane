import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, redisMock } = vi.hoisted(() => ({
    prismaMock: {
        station: { findFirst: vi.fn() },
        playlistItem: { findUnique: vi.fn() },
    },
    redisMock: { xrevrange: vi.fn() },
}));

vi.mock('../../lib/prisma', () => ({ prisma: prismaMock }));
vi.mock('../../lib/redis', () => ({ redis: redisMock }));

import {
    findCurrentTrackInEngineEvents,
    getStationRuntimeForOwner,
} from '../../domain/radio/nowPlaying.service';

describe('domain/radio/nowPlaying.service', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-07-03T00:10:52.000Z'));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('hydrates missing track duration from PlaylistItem and calculates progress', async () => {
        const startedAt = '2026-07-03T00:10:47.000Z';
        prismaMock.station.findFirst.mockResolvedValue({
            id: 's1',
            ownerId: 'u1',
            desiredState: 'on_air',
            streamUrl: 'https://stream.example/s1.mp3',
            runtimeSnapshot: null,
        });
        prismaMock.playlistItem.findUnique.mockResolvedValue({
            title: 'Elton Britt - Uranium Fever',
            artist: 'Elton Britt',
            durationMs: 120000,
            metadata: { album: 'Atomic Platters' },
        });
        redisMock.xrevrange.mockResolvedValue([
            [
                '1700000000-0',
                [
                    'type',
                    'track.started',
                    'stationId',
                    's1',
                    'timestamp',
                    startedAt,
                    'payload',
                    JSON.stringify({
                        track: {
                            itemId: 'i1',
                            title: 'Elton Britt - Uranium Fever',
                            startedAt,
                            metadata: { playlistId: 'p1', stationId: 's1' },
                        },
                    }),
                ],
            ],
        ]);

        const runtime = await getStationRuntimeForOwner('u1', 's1');

        expect(runtime.currentTrack?.durationMs).toBe(120000);
        expect(runtime.currentTrack?.artist).toBe('Elton Britt');
        expect(runtime.currentTrack?.elapsedMs).toBe(5000);
        expect(runtime.currentTrack?.progress).toBeCloseTo(5000 / 120000, 4);
    });

    it('keeps queue hints while finding the latest meaningful playback event', async () => {
        redisMock.xrevrange.mockResolvedValue([
            [
                '1700000002-0',
                [
                    'type',
                    'queue.low',
                    'stationId',
                    's1',
                    'payload',
                    JSON.stringify({ remaining: 2 }),
                ],
            ],
            [
                '1700000001-0',
                [
                    'type',
                    'track.started',
                    'stationId',
                    's1',
                    'payload',
                    JSON.stringify({ track: { itemId: 'i1' } }),
                ],
            ],
        ]);

        const runtime = await findCurrentTrackInEngineEvents({ stationId: 's1' });

        expect(runtime?.currentTrack?.itemId).toBe('i1');
        expect(runtime?.queueLength).toBe(2);
    });

    it('exposes sanitized frontend-visible media errors', async () => {
        redisMock.xrevrange.mockResolvedValue([
            [
                '1700000000-0',
                [
                    'type',
                    'media.failure',
                    'stationId',
                    's1',
                    'timestamp',
                    '2026-07-03T00:10:49.000Z',
                    'payload',
                    JSON.stringify({
                        code: 'DECODE_FAILED',
                        message: 'Track could not be decoded',
                        track: { itemId: 'i1', title: 'Broken file' },
                        stack: 'must-not-leak',
                    }),
                ],
            ],
        ]);

        const runtime = await findCurrentTrackInEngineEvents({ stationId: 's1' });

        expect(runtime?.visibleError).toEqual({
            code: 'DECODE_FAILED',
            message: 'Track could not be decoded',
            itemId: 'i1',
            title: 'Broken file',
            occurredAt: '2026-07-03T00:10:49.000Z',
        });
    });
});
