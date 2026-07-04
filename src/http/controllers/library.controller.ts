import {
    Body,
    Controller,
    Delete,
    Get,
    Patch,
    Path,
    Query,
    Request,
    Response,
    Route,
    Security,
    SuccessResponse,
    Tags,
} from 'tsoa';
import type { Request as ExpressRequest } from 'express';

import { Permission } from '../../domain/auth/permissions';
import type { OkDTO } from '../dto/common.dto';
import type { ErrorEnvelopeDTO } from '../dto/error.dto';
import type {
    LibraryTrackDTO,
    LibraryTrackListDTO,
    UpdateTrackBodyDTO,
} from '../dto/radio.dto';
import { listLibraryTracksQuerySchema, updateTrackSchema } from '../schemas/radio.schemas';
import {
    deleteLibraryTrack,
    getLibraryTrack,
    listLibraryTracks,
    updateLibraryTrack,
} from '../../domain/radio/trackLibrary.service';

@Route('library')
@Tags('Library')
@Response<ErrorEnvelopeDTO>(400, 'Validation error')
@Response<ErrorEnvelopeDTO>(401, 'Unauthorized')
@Response<ErrorEnvelopeDTO>(403, 'Forbidden')
@Response<ErrorEnvelopeDTO>(404, 'Not found')
export class LibraryController extends Controller {
    /** List every uploaded audio item available to the current user across their stations/playlists. */
    @Get('tracks')
    @Security('cookieAuth', [Permission.LIBRARY_READ])
    public async listTracks(
        @Request() req: ExpressRequest,
        @Query() stationId?: string,
        @Query() playlistId?: string,
        @Query() q?: string,
        @Query() limit?: number,
        @Query() offset?: number,
    ): Promise<LibraryTrackListDTO> {
        const query = listLibraryTracksQuerySchema.parse({
            stationId,
            playlistId,
            q,
            limit,
            offset,
        });
        return listLibraryTracks({ userId: req.user!.id, ...query });
    }

    /** Read one uploaded track/library item with station and playlist context. */
    @Get('tracks/{id}')
    @Security('cookieAuth', [Permission.LIBRARY_READ])
    public async getTrack(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<LibraryTrackDTO> {
        return getLibraryTrack(req.user!.id, id);
    }

    /** Update track metadata shown in the queue/player. */
    @Patch('tracks/{id}')
    @Security('cookieAuth', [Permission.LIBRARY_MANAGE])
    public async updateTrack(
        @Path() id: string,
        @Body() body: UpdateTrackBodyDTO,
        @Request() req: ExpressRequest,
    ): Promise<LibraryTrackDTO> {
        const input = updateTrackSchema.parse(body);
        return updateLibraryTrack(req.user!.id, id, input);
    }

    /** Remove a track item from its playlist and refill the engine queue if needed. */
    @Delete('tracks/{id}')
    @Security('cookieAuth', [Permission.LIBRARY_MANAGE])
    @SuccessResponse(204, 'No Content')
    public async deleteTrack(
        @Path() id: string,
        @Request() req: ExpressRequest,
    ): Promise<void> {
        await deleteLibraryTrack(req.user!.id, id);
        this.setStatus(204);
    }
}
