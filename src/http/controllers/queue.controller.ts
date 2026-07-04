import {
    Body,
    Controller,
    Delete,
    Get,
    Patch,
    Path,
    Post,
    Request,
    Response,
    Route,
    Security,
    Tags,
} from 'tsoa';
import type { Request as ExpressRequest } from 'express';

import { Permission } from '../../domain/auth/permissions';
import type { OkDTO } from '../dto/common.dto';
import type { ErrorEnvelopeDTO } from '../dto/error.dto';
import type {
    AddTrackNextBodyDTO,
    PlaylistItemDTO,
    QueueDTO,
    ReorderPlaylistItemsBodyDTO,
    ShuffleQueueResultDTO,
} from '../dto/radio.dto';
import { addTrackNextSchema, reorderPlaylistItemsSchema } from '../schemas/radio.schemas';
import {
    addTrackNextInStationQueue,
    getStationQueue,
    removeStationQueueItem,
    reorderStationQueue,
    shuffleStationQueue,
} from '../../domain/radio/trackLibrary.service';

@Route('stations/{stationId}/queue')
@Tags('Queue')
@Response<ErrorEnvelopeDTO>(400, 'Validation error')
@Response<ErrorEnvelopeDTO>(401, 'Unauthorized')
@Response<ErrorEnvelopeDTO>(403, 'Forbidden')
@Response<ErrorEnvelopeDTO>(404, 'Not found')
export class QueueController extends Controller {
    /** Read the editable source queue: ordered items of the active playlist. */
    @Get('')
    @Security('cookieAuth', [Permission.QUEUE_READ])
    public async getQueue(
        @Path() stationId: string,
        @Request() req: ExpressRequest,
    ): Promise<QueueDTO> {
        return getStationQueue(req.user!.id, stationId);
    }

    /** Reorder the active playlist queue. Body must contain every queue item id exactly once. */
    @Patch('reorder')
    @Security('cookieAuth', [Permission.QUEUE_MANAGE])
    public async reorderQueue(
        @Path() stationId: string,
        @Body() body: ReorderPlaylistItemsBodyDTO,
        @Request() req: ExpressRequest,
    ): Promise<QueueDTO> {
        const input = reorderPlaylistItemsSchema.parse(body);
        return reorderStationQueue(req.user!.id, stationId, input.itemIds);
    }

    /** Add a library track as the next item. If it is already in the active playlist, it is moved there. */
    @Post('next')
    @Security('cookieAuth', [Permission.QUEUE_MANAGE])
    public async addNext(
        @Path() stationId: string,
        @Body() body: AddTrackNextBodyDTO,
        @Request() req: ExpressRequest,
    ): Promise<PlaylistItemDTO> {
        const input = addTrackNextSchema.parse(body);
        return addTrackNextInStationQueue(req.user!.id, stationId, input.trackId) as Promise<PlaylistItemDTO>;
    }

    /** Shuffle the active playlist queue and switch station playback mode to shuffle with a fresh random seed. */
    @Post('shuffle')
    @Security('cookieAuth', [Permission.QUEUE_MANAGE])
    public async shuffleQueue(
        @Path() stationId: string,
        @Request() req: ExpressRequest,
    ): Promise<ShuffleQueueResultDTO> {
        return shuffleStationQueue(req.user!.id, stationId);
    }

    /** Remove one item from the active playlist queue. */
    @Delete('items/{itemId}')
    @Security('cookieAuth', [Permission.QUEUE_MANAGE])
    public async removeItem(
        @Path() stationId: string,
        @Path() itemId: string,
        @Request() req: ExpressRequest,
    ): Promise<OkDTO> {
        await removeStationQueueItem(req.user!.id, stationId, itemId);
        return { status: 'ok' };
    }
}
