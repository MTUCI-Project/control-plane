import {
    Body,
    Consumes,
    Controller,
    Delete,
    FormField,
    Get,
    Patch,
    Path,
    Post,
    Put,
    Request,
    Response,
    Route,
    Security,
    SuccessResponse,
    Tags,
    UploadedFile,
} from 'tsoa';
import type { Request as ExpressRequest } from 'express';

import { Permission } from '../../domain/auth/permissions';
import { apiError } from '../errors/ApiError';
import type { ErrorEnvelopeDTO } from '../dto/error.dto';
import type { OkDTO } from '../dto/common.dto';
import type {
    AnnouncementJobDTO,
    CreatePlaylistBodyDTO,
    CreateStationBodyDTO,
    CreateTtsAnnouncementBodyDTO,
    CurrentTrackDTO,
    DailyScheduleSlotDTO,
    PlaylistDTO,
    PlaylistItemDTO,
    PublicStationDTO,
    PutDailyScheduleBodyDTO,
    ReorderPlaylistItemsBodyDTO,
    SetActivePlaylistBodyDTO,
    StationDTO,
    StationDashboardDTO,
    StationRuntimeDTO,
    UpdatePlaylistBodyDTO,
    UpdateStationBodyDTO,
} from '../dto/radio.dto';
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
import {
    createPlaylist,
    createStation,
    deletePlaylist,
    deleteStation,
    getDailySchedule,
    getPublicStationBySlug,
    getStationById,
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
import {
    getPublicStationRuntimeBySlug,
    getStationRuntimeForOwner,
} from '../../domain/radio/nowPlaying.service';
import { getStationDashboard } from '../../domain/radio/dashboard.service';

@Route('')
@Tags('Radio')
@Response<ErrorEnvelopeDTO>(400, 'Validation error')
@Response<ErrorEnvelopeDTO>(401, 'Unauthorized')
@Response<ErrorEnvelopeDTO>(403, 'Forbidden')
@Response<ErrorEnvelopeDTO>(404, 'Not found')
export class RadioController extends Controller {
    /** Public station card by slug. Suitable for landing/player pages. */
    @Get('public/stations/{slug}')
    public async getPublicStation(
        @Path() slug: string,
    ): Promise<PublicStationDTO> {
        return getPublicStationBySlug(slug) as Promise<PublicStationDTO>;
    }

    /** Public runtime snapshot with current track, stream URL and queue hints. */
    @Get('public/stations/{slug}/runtime')
    public async getPublicStationRuntime(
        @Path() slug: string,
    ): Promise<StationRuntimeDTO> {
        return getPublicStationRuntimeBySlug(slug);
    }

    /** Public now-playing endpoint for frontend players and widgets. */
    @Get('public/stations/{slug}/current-track')
    public async getPublicCurrentTrack(
        @Path() slug: string,
    ): Promise<CurrentTrackDTO | null> {
        const runtime = await getPublicStationRuntimeBySlug(slug);
        return runtime.currentTrack;
    }

    /** List own stations. */
    @Get('stations')
    @Security('cookieAuth', [Permission.STATIONS_READ])
    public async listStations(
        @Request() req: ExpressRequest,
    ): Promise<StationDTO[]> {
        return listStations(req.user!.id) as Promise<StationDTO[]>;
    }

    /** Create a station and derive its stream mount/URL. */
    @Post('stations')
    @Security('cookieAuth', [Permission.STATIONS_CREATE])
    @SuccessResponse(201, 'Created')
    public async createStation(
        @Body() body: CreateStationBodyDTO,
        @Request() req: ExpressRequest,
    ): Promise<StationDTO> {
        const input = createStationSchema.parse(body);
        this.setStatus(201);
        return createStation(req.user!.id, input) as Promise<StationDTO>;
    }

    /** Get one own station without loading the whole station list. */
    @Get('stations/{id}')
    @Security('cookieAuth', [Permission.STATIONS_READ])
    public async getStation(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<StationDTO> {
        return getStationById(req.user!.id, id) as Promise<StationDTO>;
    }

    /** Frontend aggregate: station, runtime, schedule and counters in one request. */
    @Get('stations/{id}/dashboard')
    @Security('cookieAuth', [Permission.STATIONS_READ, Permission.RUNTIME_READ])
    public async getStationDashboard(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<StationDashboardDTO> {
        return getStationDashboard(req.user!.id, id);
    }

    /** Runtime state for station owner. Uses Redis engine events first, DB snapshot as fallback. */
    @Get('stations/{id}/runtime')
    @Security('cookieAuth', [Permission.STATIONS_READ, Permission.RUNTIME_READ])
    public async getStationRuntime(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<StationRuntimeDTO> {
        return getStationRuntimeForOwner(req.user!.id, id);
    }

    /** Current track for station owner. Uses latest Redis engine events first. */
    @Get('stations/{id}/current-track')
    @Security('cookieAuth', [Permission.STATIONS_READ, Permission.RUNTIME_READ])
    public async getCurrentTrack(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<CurrentTrackDTO | null> {
        const runtime = await getStationRuntimeForOwner(req.user!.id, id);
        return runtime.currentTrack;
    }

    /** Update own station metadata and runtime settings. */
    @Patch('stations/{id}')
    @Security('cookieAuth', [Permission.STATIONS_UPDATE])
    public async updateStation(
        @Path() id: string,
        @Body() body: UpdateStationBodyDTO,
        @Request() req: ExpressRequest,
    ): Promise<StationDTO> {
        const input = updateStationSchema.parse(body);
        return updateStation(req.user!.id, id, input) as Promise<StationDTO>;
    }

    /** Soft-delete own station and stop/delete it in engine. */
    @Delete('stations/{id}')
    @Security('cookieAuth', [Permission.STATIONS_DELETE])
    @SuccessResponse(204, 'No Content')
    public async deleteStation(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<void> {
        await deleteStation(req.user!.id, id);
        this.setStatus(204);
    }

    /** Start station playback in radio-engine. */
    @Post('stations/{id}/start')
    @Security('cookieAuth', [Permission.STATIONS_PLAYBACK])
    public async startStation(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<StationDTO> {
        return startStation(req.user!.id, id) as Promise<StationDTO>;
    }

    /** Stop station playback in radio-engine. */
    @Post('stations/{id}/stop')
    @Security('cookieAuth', [Permission.STATIONS_PLAYBACK])
    public async stopStation(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<OkDTO> {
        await stopStation(req.user!.id, id);
        return { status: 'ok' };
    }

    /** Skip the current track. */
    @Post('stations/{id}/skip')
    @Security('cookieAuth', [Permission.STATIONS_PLAYBACK])
    public async skipStation(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<OkDTO> {
        await skipStation(req.user!.id, id);
        return { status: 'ok' };
    }

    /** Set active playlist. Immediate switch triggers engine skip. */
    @Post('stations/{id}/active-playlist')
    @Security('cookieAuth', [Permission.STATIONS_UPDATE, Permission.PLAYLISTS_READ])
    public async setActivePlaylist(
        @Path() id: string,
        @Body() body: SetActivePlaylistBodyDTO,
        @Request() req: ExpressRequest,
    ): Promise<StationDTO> {
        const input = setActivePlaylistSchema.parse(body);
        return setActivePlaylist(
            req.user!.id,
            id,
            input.playlistId,
            input.switchMode,
        ) as Promise<StationDTO>;
    }

    /** Read daily playlist schedule. */
    @Get('stations/{id}/schedule/daily')
    @Security('cookieAuth', [Permission.STATIONS_READ])
    public async getDailySchedule(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<DailyScheduleSlotDTO[]> {
        return getDailySchedule(req.user!.id, id) as Promise<DailyScheduleSlotDTO[]>;
    }

    /** Replace daily playlist schedule. */
    @Put('stations/{id}/schedule/daily')
    @Security('cookieAuth', [Permission.SCHEDULES_MANAGE])
    public async setDailySchedule(
        @Path() id: string,
        @Body() body: PutDailyScheduleBodyDTO,
        @Request() req: ExpressRequest,
    ): Promise<DailyScheduleSlotDTO[]> {
        const input = putDailyScheduleSchema.parse(body);
        return setDailySchedule(
            req.user!.id,
            id,
            input.slots,
        ) as Promise<DailyScheduleSlotDTO[]>;
    }

    /** List playlists of own station. */
    @Get('stations/{id}/playlists')
    @Security('cookieAuth', [Permission.PLAYLISTS_READ])
    public async listPlaylists(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<PlaylistDTO[]> {
        return listPlaylists(req.user!.id, id) as Promise<PlaylistDTO[]>;
    }

    /** Create playlist for own station. */
    @Post('stations/{id}/playlists')
    @Security('cookieAuth', [Permission.PLAYLISTS_MANAGE])
    @SuccessResponse(201, 'Created')
    public async createPlaylist(
        @Path() id: string,
        @Body() body: CreatePlaylistBodyDTO,
        @Request() req: ExpressRequest,
    ): Promise<PlaylistDTO> {
        const input = createPlaylistSchema.parse(body);
        this.setStatus(201);
        return createPlaylist(req.user!.id, id, input) as Promise<PlaylistDTO>;
    }

    /** Update playlist metadata. */
    @Patch('playlists/{id}')
    @Security('cookieAuth', [Permission.PLAYLISTS_MANAGE])
    public async updatePlaylist(
        @Path() id: string,
        @Body() body: UpdatePlaylistBodyDTO,
        @Request() req: ExpressRequest,
    ): Promise<PlaylistDTO> {
        const input = updatePlaylistSchema.parse(body);
        return updatePlaylist(req.user!.id, id, input) as Promise<PlaylistDTO>;
    }

    /** Soft-delete playlist. */
    @Delete('playlists/{id}')
    @Security('cookieAuth', [Permission.PLAYLISTS_MANAGE])
    @SuccessResponse(204, 'No Content')
    public async deletePlaylist(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<void> {
        await deletePlaylist(req.user!.id, id);
        this.setStatus(204);
    }

    /** Upload audio file to playlist. Multipart field name: file. */
    @Post('playlists/{id}/items/upload')
    @Security('cookieAuth', [Permission.PLAYLISTS_MANAGE])
    @Consumes('multipart/form-data')
    @SuccessResponse(201, 'Created')
    public async uploadPlaylistItem(
        @Path() id: string,
        @UploadedFile('file') file: Express.Multer.File,
        @Request() req: ExpressRequest,
        @FormField() title?: string,
        @FormField() artist?: string,
    ): Promise<PlaylistItemDTO> {
        if (!file) throw apiError(400, 'FILE_REQUIRED', 'Audio file is required');
        const input = uploadPlaylistItemSchema.parse({ title, artist });
        this.setStatus(201);
        return uploadPlaylistItem({
            userId: req.user!.id,
            playlistId: id,
            file,
            title: input.title,
            artist: input.artist,
        }) as Promise<any>;
    }

    /** Reorder all playlist items. Body must contain every item id. */
    @Patch('playlists/{id}/items/reorder')
    @Security('cookieAuth', [Permission.PLAYLISTS_MANAGE])
    public async reorderPlaylistItems(
        @Path() id: string,
        @Body() body: ReorderPlaylistItemsBodyDTO,
        @Request() req: ExpressRequest,
    ): Promise<OkDTO> {
        const input = reorderPlaylistItemsSchema.parse(body);
        await reorderPlaylistItems(req.user!.id, id, input.itemIds);
        return { status: 'ok' };
    }

    /** Upload pre-recorded announcement and enqueue it for station. Multipart field name: file. */
    @Post('stations/{id}/announcements/audio')
    @Security('cookieAuth', [Permission.ANNOUNCEMENTS_MANAGE])
    @Consumes('multipart/form-data')
    @SuccessResponse(201, 'Created')
    public async createAudioAnnouncement(
        @Path() id: string,
        @UploadedFile('file') file: Express.Multer.File,
        @Request() req: ExpressRequest,
        @FormField() title?: string,
    ): Promise<AnnouncementJobDTO> {
        if (!file) throw apiError(400, 'FILE_REQUIRED', 'Audio file is required');
        const input = createAudioAnnouncementSchema.parse({ title });
        this.setStatus(201);
        return createAudioAnnouncement({
            userId: req.user!.id,
            stationId: id,
            file,
            title: input.title,
        }) as Promise<AnnouncementJobDTO>;
    }

    /** Create TTS announcement job. Returns queued/generating job. */
    @Post('stations/{id}/announcements/tts')
    @Security('cookieAuth', [Permission.ANNOUNCEMENTS_MANAGE])
    @SuccessResponse(202, 'Accepted')
    public async createTtsAnnouncement(
        @Path() id: string,
        @Body() body: CreateTtsAnnouncementBodyDTO,
        @Request() req: ExpressRequest,
    ): Promise<AnnouncementJobDTO> {
        const input = createTtsAnnouncementSchema.parse(body);
        this.setStatus(202);
        return createTtsAnnouncement({
            userId: req.user!.id,
            stationId: id,
            text: input.text,
            voiceId: input.voiceId,
            title: input.title,
        }) as Promise<AnnouncementJobDTO>;
    }

    /** Read announcement job status. */
    @Get('announcements/{id}')
    @Security('cookieAuth', [Permission.ANNOUNCEMENTS_MANAGE])
    public async getAnnouncementJob(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<AnnouncementJobDTO> {
        return getAnnouncementJob(req.user!.id, id) as Promise<AnnouncementJobDTO>;
    }
}
