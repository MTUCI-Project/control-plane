import { Router } from 'express';
import {
    createStationSchema,
    updateStationSchema,
    createPlaylistSchema,
    updatePlaylistSchema,
    uploadPlaylistItemSchema,
    reorderPlaylistItemsSchema,
    setActivePlaylistSchema,
    putDailyScheduleSchema,
    createAudioAnnouncementSchema,
    createTtsAnnouncementSchema,
} from '../schemas/radio.schemas';
import { asyncRoute, requirePermissions, upload } from './common';
import { Permission } from '../../domain/auth/permissions';
import {
    createPlaylist,
    createStation,
    deletePlaylist,
    deleteStation,
    getDailySchedule,
    getPublicStationBySlug,
    listPlaylists,
    listStations,
    reorderPlaylistItems,
    setActivePlaylist,
    setDailySchedule,
    skipStation,
    startStation,
    stopStation,
    updatePlaylist,
    updateStation,
    uploadPlaylistItem,
} from '../../domain/radio/station.service';
import {
    createAudioAnnouncement,
    createTtsAnnouncement,
    getAnnouncementJob,
} from '../../domain/radio/announcement.service';
import { apiError } from '../errors/ApiError';

export function createRadioRouter() {
    const router = Router();

    router.get(
        '/public/stations/:slug',
        asyncRoute(async (req, res) => {
            res.json(await getPublicStationBySlug(req.params.slug));
        }),
    );

    router.get(
        '/stations',
        requirePermissions([Permission.STATIONS_READ]),
        asyncRoute(async (req, res) => {
            res.json(await listStations(req.user!.id));
        }),
    );

    router.post(
        '/stations',
        requirePermissions([Permission.STATIONS_CREATE]),
        asyncRoute(async (req, res) => {
            const body = createStationSchema.parse(req.body);
            res.status(201).json(await createStation(req.user!.id, body));
        }),
    );

    router.get(
        '/stations/:id',
        requirePermissions([Permission.STATIONS_READ]),
        asyncRoute(async (req, res) => {
            const stations = await listStations(req.user!.id);
            const station = stations.find((item) => item.id === req.params.id);
            if (!station) {
                throw apiError(404, 'STATION_NOT_FOUND', 'Station not found');
            }
            res.json(station);
        }),
    );

    router.patch(
        '/stations/:id',
        requirePermissions([Permission.STATIONS_UPDATE]),
        asyncRoute(async (req, res) => {
            const body = updateStationSchema.parse(req.body);
            res.json(await updateStation(req.user!.id, req.params.id, body));
        }),
    );

    router.delete(
        '/stations/:id',
        requirePermissions([Permission.STATIONS_DELETE]),
        asyncRoute(async (req, res) => {
            await deleteStation(req.user!.id, req.params.id);
            res.status(204).end();
        }),
    );

    router.post(
        '/stations/:id/start',
        requirePermissions([Permission.STATIONS_PLAYBACK]),
        asyncRoute(async (req, res) => {
            res.json(await startStation(req.user!.id, req.params.id));
        }),
    );

    router.post(
        '/stations/:id/stop',
        requirePermissions([Permission.STATIONS_PLAYBACK]),
        asyncRoute(async (req, res) => {
            await stopStation(req.user!.id, req.params.id);
            res.json({ status: 'ok' });
        }),
    );

    router.post(
        '/stations/:id/skip',
        requirePermissions([Permission.STATIONS_PLAYBACK]),
        asyncRoute(async (req, res) => {
            await skipStation(req.user!.id, req.params.id);
            res.json({ status: 'ok' });
        }),
    );

    router.post(
        '/stations/:id/active-playlist',
        requirePermissions([
            Permission.STATIONS_UPDATE,
            Permission.PLAYLISTS_READ,
        ]),
        asyncRoute(async (req, res) => {
            const body = setActivePlaylistSchema.parse(req.body);
            res.json(
                await setActivePlaylist(
                    req.user!.id,
                    req.params.id,
                    body.playlistId,
                    body.switchMode,
                ),
            );
        }),
    );

    router.get(
        '/stations/:id/schedule/daily',
        requirePermissions([Permission.STATIONS_READ]),
        asyncRoute(async (req, res) => {
            res.json(await getDailySchedule(req.user!.id, req.params.id));
        }),
    );

    router.put(
        '/stations/:id/schedule/daily',
        requirePermissions([Permission.SCHEDULES_MANAGE]),
        asyncRoute(async (req, res) => {
            const body = putDailyScheduleSchema.parse(req.body);
            res.json(await setDailySchedule(req.user!.id, req.params.id, body.slots));
        }),
    );

    router.get(
        '/stations/:id/playlists',
        requirePermissions([Permission.PLAYLISTS_READ]),
        asyncRoute(async (req, res) => {
            res.json(await listPlaylists(req.user!.id, req.params.id));
        }),
    );

    router.post(
        '/stations/:id/playlists',
        requirePermissions([Permission.PLAYLISTS_MANAGE]),
        asyncRoute(async (req, res) => {
            const body = createPlaylistSchema.parse(req.body);
            res.status(201).json(
                await createPlaylist(req.user!.id, req.params.id, body),
            );
        }),
    );

    router.patch(
        '/playlists/:id',
        requirePermissions([Permission.PLAYLISTS_MANAGE]),
        asyncRoute(async (req, res) => {
            const body = updatePlaylistSchema.parse(req.body);
            res.json(await updatePlaylist(req.user!.id, req.params.id, body));
        }),
    );

    router.delete(
        '/playlists/:id',
        requirePermissions([Permission.PLAYLISTS_MANAGE]),
        asyncRoute(async (req, res) => {
            await deletePlaylist(req.user!.id, req.params.id);
            res.status(204).end();
        }),
    );

    router.post(
        '/playlists/:id/items/upload',
        requirePermissions([Permission.PLAYLISTS_MANAGE]),
        upload.single('file'),
        asyncRoute(async (req, res) => {
            const body = uploadPlaylistItemSchema.parse(req.body);
            res.status(201).json(
                await uploadPlaylistItem({
                    userId: req.user!.id,
                    playlistId: req.params.id,
                    file: req.file!,
                    title: body.title,
                    artist: body.artist,
                }),
            );
        }),
    );

    router.patch(
        '/playlists/:id/items/reorder',
        requirePermissions([Permission.PLAYLISTS_MANAGE]),
        asyncRoute(async (req, res) => {
            const body = reorderPlaylistItemsSchema.parse(req.body);
            await reorderPlaylistItems(req.user!.id, req.params.id, body.itemIds);
            res.json({ status: 'ok' });
        }),
    );

    router.post(
        '/stations/:id/announcements/audio',
        requirePermissions([Permission.ANNOUNCEMENTS_MANAGE]),
        upload.single('file'),
        asyncRoute(async (req, res) => {
            const body = createAudioAnnouncementSchema.parse(req.body);
            res.status(201).json(
                await createAudioAnnouncement({
                    userId: req.user!.id,
                    stationId: req.params.id,
                    file: req.file!,
                    title: body.title,
                }),
            );
        }),
    );

    router.post(
        '/stations/:id/announcements/tts',
        requirePermissions([Permission.ANNOUNCEMENTS_MANAGE]),
        asyncRoute(async (req, res) => {
            const body = createTtsAnnouncementSchema.parse(req.body);
            res.status(202).json(
                await createTtsAnnouncement({
                    userId: req.user!.id,
                    stationId: req.params.id,
                    text: body.text,
                    voiceId: body.voiceId,
                    title: body.title,
                }),
            );
        }),
    );

    router.get(
        '/announcements/:id',
        requirePermissions([Permission.ANNOUNCEMENTS_MANAGE]),
        asyncRoute(async (req, res) => {
            res.json(await getAnnouncementJob(req.user!.id, req.params.id));
        }),
    );

    return router;
}
