import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { Permission } from '../../domain/auth/permissions';
import { apiError } from '../errors/ApiError';
import { asyncRoute, requireAuth, requirePermissions } from './common';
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

async function resolveRoleId(input: z.infer<typeof assignRoleSchema>) {
    if (input.roleId) return input.roleId;
    if (!input.roleKey) {
        throw apiError(400, 'ROLE_REQUIRED', 'roleId or roleKey is required');
    }
    const role = await prisma.role.findUnique({ where: { key: input.roleKey } });
    if (!role) throw apiError(404, 'ROLE_NOT_FOUND', 'Role not found');
    return role.id;
}

export function createAdminRouter() {
    const router = Router();

    router.use('/admin', requireAuth());

    router.get(
        '/admin/users',
        requirePermissions([Permission.USERS_READ]),
        asyncRoute(async (req, res) => {
            const query = userListSchema.parse(req.query);
            res.json(
                await prisma.user.findMany({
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
                }),
            );
        }),
    );

    router.get(
        '/admin/users/:id',
        requirePermissions([Permission.USERS_READ]),
        asyncRoute(async (req, res) => {
            const user = await prisma.user.findUnique({
                where: { id: req.params.id },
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
            res.json(user);
        }),
    );

    router.post(
        '/admin/users/:id/ban',
        requirePermissions([Permission.USERS_BAN]),
        asyncRoute(async (req, res) => {
            res.json(
                await prisma.user.update({
                    where: { id: req.params.id },
                    data: { isBanned: true },
                }),
            );
        }),
    );

    router.post(
        '/admin/users/:id/unban',
        requirePermissions([Permission.USERS_BAN]),
        asyncRoute(async (req, res) => {
            res.json(
                await prisma.user.update({
                    where: { id: req.params.id },
                    data: { isBanned: false },
                }),
            );
        }),
    );

    router.delete(
        '/admin/users/:id',
        requirePermissions([Permission.USERS_MANAGE]),
        asyncRoute(async (req, res) => {
            await prisma.user.update({
                where: { id: req.params.id },
                data: { deletedAt: new Date() },
            });
            res.status(204).end();
        }),
    );

    router.post(
        '/admin/users/:id/restore',
        requirePermissions([Permission.USERS_MANAGE]),
        asyncRoute(async (req, res) => {
            res.json(
                await prisma.user.update({
                    where: { id: req.params.id },
                    data: { deletedAt: null },
                }),
            );
        }),
    );

    router.get(
        '/admin/roles',
        requirePermissions([Permission.ROLES_READ]),
        asyncRoute(async (_req, res) => {
            res.json(
                await prisma.role.findMany({
                    orderBy: { key: 'asc' },
                    include: { permissions: { include: { permission: true } } },
                }),
            );
        }),
    );

    router.get(
        '/admin/permissions',
        requirePermissions([Permission.PERMISSIONS_READ]),
        asyncRoute(async (_req, res) => {
            res.json(await prisma.permission.findMany({ orderBy: { key: 'asc' } }));
        }),
    );

    router.post(
        '/admin/users/:id/roles',
        requirePermissions([Permission.ROLES_ASSIGN]),
        asyncRoute(async (req, res) => {
            const body = assignRoleSchema.parse(req.body);
            const roleId = await resolveRoleId(body);
            res.status(201).json(
                await prisma.roleAssignment.upsert({
                    where: {
                        userId_roleId: { userId: req.params.id, roleId },
                    },
                    update: {},
                    create: {
                        userId: req.params.id,
                        roleId,
                        createdById: req.user!.id,
                    },
                }),
            );
        }),
    );

    router.delete(
        '/admin/users/:id/roles/:roleId',
        requirePermissions([Permission.ROLES_ASSIGN]),
        asyncRoute(async (req, res) => {
            await prisma.roleAssignment.delete({
                where: {
                    userId_roleId: {
                        userId: req.params.id,
                        roleId: req.params.roleId,
                    },
                },
            });
            res.status(204).end();
        }),
    );

    router.get(
        '/admin/stations',
        requirePermissions([Permission.STATIONS_READ_ALL]),
        asyncRoute(async (req, res) => {
            const query = stationListSchema.parse(req.query);
            res.json(
                await prisma.station.findMany({
                    where: {
                        ...(query.ownerId ? { ownerId: query.ownerId } : {}),
                        ...(query.includeDeleted ? {} : { deletedAt: null }),
                    },
                    orderBy: { createdAt: 'desc' },
                    skip: query.offset,
                    take: query.limit,
                    include: { owner: { select: { id: true, email: true, displayName: true } } },
                }),
            );
        }),
    );

    router.get(
        '/admin/stations/:id',
        requirePermissions([Permission.STATIONS_READ_ALL]),
        asyncRoute(async (req, res) => {
            const station = await prisma.station.findUnique({
                where: { id: req.params.id },
                include: {
                    owner: { select: { id: true, email: true, displayName: true } },
                    activePlaylist: true,
                    pendingPlaylist: true,
                },
            });
            if (!station) {
                throw apiError(404, 'STATION_NOT_FOUND', 'Station not found');
            }
            res.json(station);
        }),
    );

    router.patch(
        '/admin/stations/:id',
        requirePermissions([Permission.STATIONS_MANAGE_ALL]),
        asyncRoute(async (req, res) => {
            const station = await getStationOrThrow(req.params.id);
            const body = updateStationSchema.parse(req.body);
            res.json(await updateStation(station.ownerId, station.id, body));
        }),
    );

    router.delete(
        '/admin/stations/:id',
        requirePermissions([Permission.STATIONS_MANAGE_ALL]),
        asyncRoute(async (req, res) => {
            const station = await getStationOrThrow(req.params.id);
            await deleteStation(station.ownerId, station.id);
            res.status(204).end();
        }),
    );

    router.post(
        '/admin/stations/:id/start',
        requirePermissions([Permission.STATIONS_MANAGE_ALL]),
        asyncRoute(async (req, res) => {
            const station = await getStationOrThrow(req.params.id);
            res.json(await startStation(station.ownerId, station.id));
        }),
    );

    router.post(
        '/admin/stations/:id/stop',
        requirePermissions([Permission.STATIONS_MANAGE_ALL]),
        asyncRoute(async (req, res) => {
            const station = await getStationOrThrow(req.params.id);
            await stopStation(station.ownerId, station.id);
            res.json({ status: 'ok' });
        }),
    );

    router.post(
        '/admin/stations/:id/skip',
        requirePermissions([Permission.STATIONS_MANAGE_ALL]),
        asyncRoute(async (req, res) => {
            const station = await getStationOrThrow(req.params.id);
            await skipStation(station.ownerId, station.id);
            res.json({ status: 'ok' });
        }),
    );

    router.get(
        '/admin/engine-events',
        requirePermissions([Permission.ENGINE_EVENTS_READ_ALL]),
        asyncRoute(async (req, res) => {
            const query = engineEventListSchema.parse(req.query);
            res.json(
                await prisma.engineEvent.findMany({
                    where: {
                        ...(query.stationId ? { stationId: query.stationId } : {}),
                        ...(query.type ? { type: query.type } : {}),
                        ...(query.status ? { status: query.status } : {}),
                    },
                    orderBy: { createdAt: 'desc' },
                    skip: query.offset,
                    take: query.limit,
                }),
            );
        }),
    );

    return router;
}
