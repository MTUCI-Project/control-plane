"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRadioRouter = createRadioRouter;
const express_1 = require("express");
const radio_schemas_1 = require("../schemas/radio.schemas");
const common_1 = require("./common");
const permissions_1 = require("../../domain/auth/permissions");
const station_service_1 = require("../../domain/radio/station.service");
const announcement_service_1 = require("../../domain/radio/announcement.service");
const ApiError_1 = require("../errors/ApiError");
function createRadioRouter() {
    const router = (0, express_1.Router)();
    router.get('/public/stations/:slug', (0, common_1.asyncRoute)(async (req, res) => {
        res.json(await (0, station_service_1.getPublicStationBySlug)(req.params.slug));
    }));
    router.get('/stations', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_READ]), (0, common_1.asyncRoute)(async (req, res) => {
        res.json(await (0, station_service_1.listStations)(req.user.id));
    }));
    router.post('/stations', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_CREATE]), (0, common_1.asyncRoute)(async (req, res) => {
        const body = radio_schemas_1.createStationSchema.parse(req.body);
        res.status(201).json(await (0, station_service_1.createStation)(req.user.id, body));
    }));
    router.get('/stations/:id', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_READ]), (0, common_1.asyncRoute)(async (req, res) => {
        const stations = await (0, station_service_1.listStations)(req.user.id);
        const station = stations.find((item) => item.id === req.params.id);
        if (!station) {
            throw (0, ApiError_1.apiError)(404, 'STATION_NOT_FOUND', 'Station not found');
        }
        res.json(station);
    }));
    router.patch('/stations/:id', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_UPDATE]), (0, common_1.asyncRoute)(async (req, res) => {
        const body = radio_schemas_1.updateStationSchema.parse(req.body);
        res.json(await (0, station_service_1.updateStation)(req.user.id, req.params.id, body));
    }));
    router.delete('/stations/:id', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_DELETE]), (0, common_1.asyncRoute)(async (req, res) => {
        await (0, station_service_1.deleteStation)(req.user.id, req.params.id);
        res.status(204).end();
    }));
    router.post('/stations/:id/start', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_PLAYBACK]), (0, common_1.asyncRoute)(async (req, res) => {
        res.json(await (0, station_service_1.startStation)(req.user.id, req.params.id));
    }));
    router.post('/stations/:id/stop', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_PLAYBACK]), (0, common_1.asyncRoute)(async (req, res) => {
        await (0, station_service_1.stopStation)(req.user.id, req.params.id);
        res.json({ status: 'ok' });
    }));
    router.post('/stations/:id/skip', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_PLAYBACK]), (0, common_1.asyncRoute)(async (req, res) => {
        await (0, station_service_1.skipStation)(req.user.id, req.params.id);
        res.json({ status: 'ok' });
    }));
    router.post('/stations/:id/active-playlist', (0, common_1.requirePermissions)([
        permissions_1.Permission.STATIONS_UPDATE,
        permissions_1.Permission.PLAYLISTS_READ,
    ]), (0, common_1.asyncRoute)(async (req, res) => {
        const body = radio_schemas_1.setActivePlaylistSchema.parse(req.body);
        res.json(await (0, station_service_1.setActivePlaylist)(req.user.id, req.params.id, body.playlistId, body.switchMode));
    }));
    router.get('/stations/:id/schedule/daily', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_READ]), (0, common_1.asyncRoute)(async (req, res) => {
        res.json(await (0, station_service_1.getDailySchedule)(req.user.id, req.params.id));
    }));
    router.put('/stations/:id/schedule/daily', (0, common_1.requirePermissions)([permissions_1.Permission.SCHEDULES_MANAGE]), (0, common_1.asyncRoute)(async (req, res) => {
        const body = radio_schemas_1.putDailyScheduleSchema.parse(req.body);
        res.json(await (0, station_service_1.setDailySchedule)(req.user.id, req.params.id, body.slots));
    }));
    router.get('/stations/:id/playlists', (0, common_1.requirePermissions)([permissions_1.Permission.PLAYLISTS_READ]), (0, common_1.asyncRoute)(async (req, res) => {
        res.json(await (0, station_service_1.listPlaylists)(req.user.id, req.params.id));
    }));
    router.post('/stations/:id/playlists', (0, common_1.requirePermissions)([permissions_1.Permission.PLAYLISTS_MANAGE]), (0, common_1.asyncRoute)(async (req, res) => {
        const body = radio_schemas_1.createPlaylistSchema.parse(req.body);
        res.status(201).json(await (0, station_service_1.createPlaylist)(req.user.id, req.params.id, body));
    }));
    router.patch('/playlists/:id', (0, common_1.requirePermissions)([permissions_1.Permission.PLAYLISTS_MANAGE]), (0, common_1.asyncRoute)(async (req, res) => {
        const body = radio_schemas_1.updatePlaylistSchema.parse(req.body);
        res.json(await (0, station_service_1.updatePlaylist)(req.user.id, req.params.id, body));
    }));
    router.delete('/playlists/:id', (0, common_1.requirePermissions)([permissions_1.Permission.PLAYLISTS_MANAGE]), (0, common_1.asyncRoute)(async (req, res) => {
        await (0, station_service_1.deletePlaylist)(req.user.id, req.params.id);
        res.status(204).end();
    }));
    router.post('/playlists/:id/items/upload', (0, common_1.requirePermissions)([permissions_1.Permission.PLAYLISTS_MANAGE]), common_1.upload.single('file'), (0, common_1.asyncRoute)(async (req, res) => {
        const body = radio_schemas_1.uploadPlaylistItemSchema.parse(req.body);
        res.status(201).json(await (0, station_service_1.uploadPlaylistItem)({
            userId: req.user.id,
            playlistId: req.params.id,
            file: req.file,
            title: body.title,
            artist: body.artist,
        }));
    }));
    router.patch('/playlists/:id/items/reorder', (0, common_1.requirePermissions)([permissions_1.Permission.PLAYLISTS_MANAGE]), (0, common_1.asyncRoute)(async (req, res) => {
        const body = radio_schemas_1.reorderPlaylistItemsSchema.parse(req.body);
        await (0, station_service_1.reorderPlaylistItems)(req.user.id, req.params.id, body.itemIds);
        res.json({ status: 'ok' });
    }));
    router.post('/stations/:id/announcements/audio', (0, common_1.requirePermissions)([permissions_1.Permission.ANNOUNCEMENTS_MANAGE]), common_1.upload.single('file'), (0, common_1.asyncRoute)(async (req, res) => {
        const body = radio_schemas_1.createAudioAnnouncementSchema.parse(req.body);
        res.status(201).json(await (0, announcement_service_1.createAudioAnnouncement)({
            userId: req.user.id,
            stationId: req.params.id,
            file: req.file,
            title: body.title,
        }));
    }));
    router.post('/stations/:id/announcements/tts', (0, common_1.requirePermissions)([permissions_1.Permission.ANNOUNCEMENTS_MANAGE]), (0, common_1.asyncRoute)(async (req, res) => {
        const body = radio_schemas_1.createTtsAnnouncementSchema.parse(req.body);
        res.status(202).json(await (0, announcement_service_1.createTtsAnnouncement)({
            userId: req.user.id,
            stationId: req.params.id,
            text: body.text,
            voiceId: body.voiceId,
            title: body.title,
        }));
    }));
    router.get('/announcements/:id', (0, common_1.requirePermissions)([permissions_1.Permission.ANNOUNCEMENTS_MANAGE]), (0, common_1.asyncRoute)(async (req, res) => {
        res.json(await (0, announcement_service_1.getAnnouncementJob)(req.user.id, req.params.id));
    }));
    return router;
}
