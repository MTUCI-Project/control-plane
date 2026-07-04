import {
    Body,
    Controller,
    Delete,
    Get,
    Patch,
    Path,
    Post,
    Query,
    Request,
    Response,
    Route,
    Security,
    SuccessResponse,
    Tags,
} from 'tsoa';
import type { Request as ExpressRequest } from 'express';
import { z } from 'zod';

import { prisma } from '../../lib/prisma';
import { Permission } from '../../domain/auth/permissions';
import { apiError } from '../errors/ApiError';
import type { ErrorEnvelopeDTO } from '../dto/error.dto';
import type { OkDTO } from '../dto/common.dto';
import type { UpdateStationBodyDTO } from '../dto/radio.dto';
import type {
    AdminEngineEventDTO,
    AdminStationDTO,
    AdminUserDTO,
    AdminUserListItemDTO,
    AssignRoleBodyDTO,
    PermissionDTO,
    RoleAssignmentDTO,
    RoleDTO,
} from '../dto/admin.dto';
import {
    deleteStation,
    skipStation,
    startStation,
    stopStation,
    updateStation,
} from '../../domain/radio/station.service';
import { updateStationSchema } from '../schemas/radio.schemas';

const paginationSchema = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
});

const userListSchema = paginationSchema.extend({
    includeDeleted: z.coerce.boolean().default(false),
});

const stationListSchema = paginationSchema.extend({
    ownerId: z.string().uuid().optional(),
    includeDeleted: z.coerce.boolean().default(false),
});

const engineEventListSchema = paginationSchema.extend({
    stationId: z.string().uuid().optional(),
    type: z.string().trim().min(1).optional(),
    status: z.enum(['received', 'processed', 'failed']).optional(),
});

const assignRoleSchema = z.object({
    roleId: z.string().uuid().optional(),
    roleKey: z.string().trim().min(1).optional(),
});

async function getStationOrThrow(stationId: string) {
    const station = await prisma.station.findUnique({ where: { id: stationId } });
    if (!station) throw apiError(404, 'STATION_NOT_FOUND', 'Station not found');
    return station;
}

async function resolveRoleId(input: AssignRoleBodyDTO) {
    if (input.roleId) return input.roleId;
    if (!input.roleKey) {
        throw apiError(400, 'ROLE_REQUIRED', 'roleId or roleKey is required');
    }
    const role = await prisma.role.findUnique({ where: { key: input.roleKey } });
    if (!role) throw apiError(404, 'ROLE_NOT_FOUND', 'Role not found');
    return role.id;
}

@Route('admin')
@Tags('Admin')
@Response<ErrorEnvelopeDTO>(400, 'Validation error')
@Response<ErrorEnvelopeDTO>(401, 'Unauthorized')
@Response<ErrorEnvelopeDTO>(403, 'Forbidden')
@Response<ErrorEnvelopeDTO>(404, 'Not found')
export class AdminController extends Controller {
    /** List users for admin panel. */
    @Get('users')
    @Security('cookieAuth', [Permission.USERS_READ])
    public async listUsers(
        @Query() limit?: number,
        @Query() offset?: number,
        @Query() includeDeleted?: boolean,
    ): Promise<AdminUserListItemDTO[]> {
        const query = userListSchema.parse({ limit, offset, includeDeleted });
        return prisma.user.findMany({
            where: query.includeDeleted ? {} : { deletedAt: null },
            orderBy: { createdAt: 'desc' },
            skip: query.offset,
            take: query.limit,
            select: {
                id: true,
                email: true,
                displayName: true,
                isBanned: true,
                createdAt: true,
                updatedAt: true,
                deletedAt: true,
            },
        });
    }

    /** Get user details with assigned roles. */
    @Get('users/{id}')
    @Security('cookieAuth', [Permission.USERS_READ])
    public async getUser(@Path() id: string): Promise<AdminUserDTO> {
        const user = await prisma.user.findUnique({
            where: { id },
            select: {
                id: true,
                email: true,
                displayName: true,
                isBanned: true,
                createdAt: true,
                updatedAt: true,
                deletedAt: true,
                assignments: {
                    select: { role: { select: { id: true, key: true, name: true } } },
                },
            },
        });
        if (!user) throw apiError(404, 'USER_NOT_FOUND', 'User not found');
        return user;
    }

    /** Ban a user. */
    @Post('users/{id}/ban')
    @Security('cookieAuth', [Permission.USERS_BAN])
    public async banUser(@Path() id: string): Promise<AdminUserListItemDTO> {
        return prisma.user.update({ where: { id }, data: { isBanned: true } });
    }

    /** Unban a user. */
    @Post('users/{id}/unban')
    @Security('cookieAuth', [Permission.USERS_BAN])
    public async unbanUser(@Path() id: string): Promise<AdminUserListItemDTO> {
        return prisma.user.update({ where: { id }, data: { isBanned: false } });
    }

    /** Soft-delete a user. */
    @Delete('users/{id}')
    @Security('cookieAuth', [Permission.USERS_MANAGE])
    @SuccessResponse(204, 'No Content')
    public async deleteUser(@Path() id: string): Promise<void> {
        await prisma.user.update({ where: { id }, data: { deletedAt: new Date() } });
        this.setStatus(204);
    }

    /** Restore a soft-deleted user. */
    @Post('users/{id}/restore')
    @Security('cookieAuth', [Permission.USERS_MANAGE])
    public async restoreUser(@Path() id: string): Promise<AdminUserListItemDTO> {
        return prisma.user.update({ where: { id }, data: { deletedAt: null } });
    }

    /** List roles with permissions. */
    @Get('roles')
    @Security('cookieAuth', [Permission.ROLES_READ])
    public async listRoles(): Promise<RoleDTO[]> {
        return prisma.role.findMany({
            orderBy: { key: 'asc' },
            include: { permissions: { include: { permission: true } } },
        }) as Promise<RoleDTO[]>;
    }

    /** List available permissions. */
    @Get('permissions')
    @Security('cookieAuth', [Permission.PERMISSIONS_READ])
    public async listPermissions(): Promise<PermissionDTO[]> {
        return prisma.permission.findMany({ orderBy: { key: 'asc' } });
    }

    /** Assign role to user by roleId or roleKey. */
    @Post('users/{id}/roles')
    @Security('cookieAuth', [Permission.ROLES_ASSIGN])
    @SuccessResponse(201, 'Created')
    public async assignRole(
        @Path() id: string,
        @Body() body: AssignRoleBodyDTO,
        @Request() req: ExpressRequest,
    ): Promise<RoleAssignmentDTO> {
        const input = assignRoleSchema.parse(body);
        const roleId = await resolveRoleId(input);
        this.setStatus(201);
        return prisma.roleAssignment.upsert({
            where: { userId_roleId: { userId: id, roleId } },
            update: {},
            create: { userId: id, roleId, createdById: req.user!.id },
        });
    }

    /** Remove role assignment from user. */
    @Delete('users/{id}/roles/{roleId}')
    @Security('cookieAuth', [Permission.ROLES_ASSIGN])
    @SuccessResponse(204, 'No Content')
    public async removeRole(
        @Path() id: string,
        @Path() roleId: string,
    ): Promise<void> {
        await prisma.roleAssignment.delete({
            where: { userId_roleId: { userId: id, roleId } },
        });
        this.setStatus(204);
    }

    /** List stations across all users. */
    @Get('stations')
    @Security('cookieAuth', [Permission.STATIONS_READ_ALL])
    public async listStations(
        @Query() limit?: number,
        @Query() offset?: number,
        @Query() ownerId?: string,
        @Query() includeDeleted?: boolean,
    ): Promise<AdminStationDTO[]> {
        const query = stationListSchema.parse({
            limit,
            offset,
            ownerId,
            includeDeleted,
        });
        return prisma.station.findMany({
            where: {
                ...(query.ownerId ? { ownerId: query.ownerId } : {}),
                ...(query.includeDeleted ? {} : { deletedAt: null }),
            },
            orderBy: { createdAt: 'desc' },
            skip: query.offset,
            take: query.limit,
            include: { owner: { select: { id: true, email: true, displayName: true } } },
        }) as Promise<AdminStationDTO[]>;
    }

    /** Get station by id across all users. */
    @Get('stations/{id}')
    @Security('cookieAuth', [Permission.STATIONS_READ_ALL])
    public async getStation(@Path() id: string): Promise<AdminStationDTO> {
        const station = await prisma.station.findUnique({
            where: { id },
            include: {
                owner: { select: { id: true, email: true, displayName: true } },
                activePlaylist: true,
                pendingPlaylist: true,
            },
        });
        if (!station) throw apiError(404, 'STATION_NOT_FOUND', 'Station not found');
        return station as AdminStationDTO;
    }

    /** Update any station. */
    @Patch('stations/{id}')
    @Security('cookieAuth', [Permission.STATIONS_MANAGE_ALL])
    public async updateStation(
        @Path() id: string,
        @Body() body: UpdateStationBodyDTO,
    ): Promise<AdminStationDTO> {
        const station = await getStationOrThrow(id);
        const input = updateStationSchema.parse(body);
        return updateStation(station.ownerId, station.id, input) as Promise<AdminStationDTO>;
    }

    /** Soft-delete any station and remove it from engine. */
    @Delete('stations/{id}')
    @Security('cookieAuth', [Permission.STATIONS_MANAGE_ALL])
    @SuccessResponse(204, 'No Content')
    public async deleteStation(@Path() id: string): Promise<void> {
        const station = await getStationOrThrow(id);
        await deleteStation(station.ownerId, station.id);
        this.setStatus(204);
    }

    /** Start any station. */
    @Post('stations/{id}/start')
    @Security('cookieAuth', [Permission.STATIONS_MANAGE_ALL])
    public async startStation(@Path() id: string): Promise<AdminStationDTO> {
        const station = await getStationOrThrow(id);
        return startStation(station.ownerId, station.id) as Promise<AdminStationDTO>;
    }

    /** Stop any station. */
    @Post('stations/{id}/stop')
    @Security('cookieAuth', [Permission.STATIONS_MANAGE_ALL])
    public async stopStation(@Path() id: string): Promise<OkDTO> {
        const station = await getStationOrThrow(id);
        await stopStation(station.ownerId, station.id);
        return { status: 'ok' };
    }

    /** Skip current track on any station. */
    @Post('stations/{id}/skip')
    @Security('cookieAuth', [Permission.STATIONS_MANAGE_ALL])
    public async skipStation(@Path() id: string): Promise<OkDTO> {
        const station = await getStationOrThrow(id);
        await skipStation(station.ownerId, station.id);
        return { status: 'ok' };
    }

    /** List radio-engine events persisted from Redis stream. */
    @Get('engine-events')
    @Security('cookieAuth', [Permission.ENGINE_EVENTS_READ_ALL])
    public async listEngineEvents(
        @Query() limit?: number,
        @Query() offset?: number,
        @Query() stationId?: string,
        @Query() type?: string,
        @Query() status?: 'received' | 'processed' | 'failed',
    ): Promise<AdminEngineEventDTO[]> {
        const query = engineEventListSchema.parse({
            limit,
            offset,
            stationId,
            type,
            status,
        });
        return prisma.engineEvent.findMany({
            where: {
                ...(query.stationId ? { stationId: query.stationId } : {}),
                ...(query.type ? { type: query.type } : {}),
                ...(query.status ? { status: query.status } : {}),
            },
            orderBy: { createdAt: 'desc' },
            skip: query.offset,
            take: query.limit,
        }) as Promise<AdminEngineEventDTO[]>;
    }
}
