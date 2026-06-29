"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAdminRouter = createAdminRouter;
const express_1 = require("express");
const zod_1 = require("zod");
const prisma_1 = require("../../lib/prisma");
const permissions_1 = require("../../domain/auth/permissions");
const ApiError_1 = require("../errors/ApiError");
const common_1 = require("./common");
const station_service_1 = require("../../domain/radio/station.service");
const radio_schemas_1 = require("../schemas/radio.schemas");
const paginationSchema = zod_1.z.object({
    limit: zod_1.z.coerce.number().int().min(1).max(100).default(50),
    offset: zod_1.z.coerce.number().int().min(0).default(0),
});
const userListSchema = paginationSchema.extend({
    includeDeleted: zod_1.z.coerce.boolean().default(false),
});
const stationListSchema = paginationSchema.extend({
    ownerId: zod_1.z.string().uuid().optional(),
    includeDeleted: zod_1.z.coerce.boolean().default(false),
});
const engineEventListSchema = paginationSchema.extend({
    stationId: zod_1.z.string().uuid().optional(),
    type: zod_1.z.string().trim().min(1).optional(),
    status: zod_1.z.enum(['received', 'processed', 'failed']).optional(),
});
const assignRoleSchema = zod_1.z.object({
    roleId: zod_1.z.string().uuid().optional(),
    roleKey: zod_1.z.string().trim().min(1).optional(),
});
async function getStationOrThrow(stationId) {
    const station = await prisma_1.prisma.station.findUnique({ where: { id: stationId } });
    if (!station)
        throw (0, ApiError_1.apiError)(404, 'STATION_NOT_FOUND', 'Station not found');
    return station;
}
async function resolveRoleId(input) {
    if (input.roleId)
        return input.roleId;
    if (!input.roleKey) {
        throw (0, ApiError_1.apiError)(400, 'ROLE_REQUIRED', 'roleId or roleKey is required');
    }
    const role = await prisma_1.prisma.role.findUnique({ where: { key: input.roleKey } });
    if (!role)
        throw (0, ApiError_1.apiError)(404, 'ROLE_NOT_FOUND', 'Role not found');
    return role.id;
}
function createAdminRouter() {
    const router = (0, express_1.Router)();
    router.use('/admin', (0, common_1.requireAuth)());
    router.get('/admin/users', (0, common_1.requirePermissions)([permissions_1.Permission.USERS_READ]), (0, common_1.asyncRoute)(async (req, res) => {
        const query = userListSchema.parse(req.query);
        res.json(await prisma_1.prisma.user.findMany({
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
        }));
    }));
    router.get('/admin/users/:id', (0, common_1.requirePermissions)([permissions_1.Permission.USERS_READ]), (0, common_1.asyncRoute)(async (req, res) => {
        const user = await prisma_1.prisma.user.findUnique({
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
        if (!user)
            throw (0, ApiError_1.apiError)(404, 'USER_NOT_FOUND', 'User not found');
        res.json(user);
    }));
    router.post('/admin/users/:id/ban', (0, common_1.requirePermissions)([permissions_1.Permission.USERS_BAN]), (0, common_1.asyncRoute)(async (req, res) => {
        res.json(await prisma_1.prisma.user.update({
            where: { id: req.params.id },
            data: { isBanned: true },
        }));
    }));
    router.post('/admin/users/:id/unban', (0, common_1.requirePermissions)([permissions_1.Permission.USERS_BAN]), (0, common_1.asyncRoute)(async (req, res) => {
        res.json(await prisma_1.prisma.user.update({
            where: { id: req.params.id },
            data: { isBanned: false },
        }));
    }));
    router.delete('/admin/users/:id', (0, common_1.requirePermissions)([permissions_1.Permission.USERS_MANAGE]), (0, common_1.asyncRoute)(async (req, res) => {
        await prisma_1.prisma.user.update({
            where: { id: req.params.id },
            data: { deletedAt: new Date() },
        });
        res.status(204).end();
    }));
    router.post('/admin/users/:id/restore', (0, common_1.requirePermissions)([permissions_1.Permission.USERS_MANAGE]), (0, common_1.asyncRoute)(async (req, res) => {
        res.json(await prisma_1.prisma.user.update({
            where: { id: req.params.id },
            data: { deletedAt: null },
        }));
    }));
    router.get('/admin/roles', (0, common_1.requirePermissions)([permissions_1.Permission.ROLES_READ]), (0, common_1.asyncRoute)(async (_req, res) => {
        res.json(await prisma_1.prisma.role.findMany({
            orderBy: { key: 'asc' },
            include: { permissions: { include: { permission: true } } },
        }));
    }));
    router.get('/admin/permissions', (0, common_1.requirePermissions)([permissions_1.Permission.PERMISSIONS_READ]), (0, common_1.asyncRoute)(async (_req, res) => {
        res.json(await prisma_1.prisma.permission.findMany({ orderBy: { key: 'asc' } }));
    }));
    router.post('/admin/users/:id/roles', (0, common_1.requirePermissions)([permissions_1.Permission.ROLES_ASSIGN]), (0, common_1.asyncRoute)(async (req, res) => {
        const body = assignRoleSchema.parse(req.body);
        const roleId = await resolveRoleId(body);
        res.status(201).json(await prisma_1.prisma.roleAssignment.upsert({
            where: {
                userId_roleId: { userId: req.params.id, roleId },
            },
            update: {},
            create: {
                userId: req.params.id,
                roleId,
                createdById: req.user.id,
            },
        }));
    }));
    router.delete('/admin/users/:id/roles/:roleId', (0, common_1.requirePermissions)([permissions_1.Permission.ROLES_ASSIGN]), (0, common_1.asyncRoute)(async (req, res) => {
        await prisma_1.prisma.roleAssignment.delete({
            where: {
                userId_roleId: {
                    userId: req.params.id,
                    roleId: req.params.roleId,
                },
            },
        });
        res.status(204).end();
    }));
    router.get('/admin/stations', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_READ_ALL]), (0, common_1.asyncRoute)(async (req, res) => {
        const query = stationListSchema.parse(req.query);
        res.json(await prisma_1.prisma.station.findMany({
            where: {
                ...(query.ownerId ? { ownerId: query.ownerId } : {}),
                ...(query.includeDeleted ? {} : { deletedAt: null }),
            },
            orderBy: { createdAt: 'desc' },
            skip: query.offset,
            take: query.limit,
            include: { owner: { select: { id: true, email: true, displayName: true } } },
        }));
    }));
    router.get('/admin/stations/:id', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_READ_ALL]), (0, common_1.asyncRoute)(async (req, res) => {
        const station = await prisma_1.prisma.station.findUnique({
            where: { id: req.params.id },
            include: {
                owner: { select: { id: true, email: true, displayName: true } },
                activePlaylist: true,
                pendingPlaylist: true,
            },
        });
        if (!station) {
            throw (0, ApiError_1.apiError)(404, 'STATION_NOT_FOUND', 'Station not found');
        }
        res.json(station);
    }));
    router.patch('/admin/stations/:id', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_MANAGE_ALL]), (0, common_1.asyncRoute)(async (req, res) => {
        const station = await getStationOrThrow(req.params.id);
        const body = radio_schemas_1.updateStationSchema.parse(req.body);
        res.json(await (0, station_service_1.updateStation)(station.ownerId, station.id, body));
    }));
    router.delete('/admin/stations/:id', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_MANAGE_ALL]), (0, common_1.asyncRoute)(async (req, res) => {
        const station = await getStationOrThrow(req.params.id);
        await (0, station_service_1.deleteStation)(station.ownerId, station.id);
        res.status(204).end();
    }));
    router.post('/admin/stations/:id/start', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_MANAGE_ALL]), (0, common_1.asyncRoute)(async (req, res) => {
        const station = await getStationOrThrow(req.params.id);
        res.json(await (0, station_service_1.startStation)(station.ownerId, station.id));
    }));
    router.post('/admin/stations/:id/stop', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_MANAGE_ALL]), (0, common_1.asyncRoute)(async (req, res) => {
        const station = await getStationOrThrow(req.params.id);
        await (0, station_service_1.stopStation)(station.ownerId, station.id);
        res.json({ status: 'ok' });
    }));
    router.post('/admin/stations/:id/skip', (0, common_1.requirePermissions)([permissions_1.Permission.STATIONS_MANAGE_ALL]), (0, common_1.asyncRoute)(async (req, res) => {
        const station = await getStationOrThrow(req.params.id);
        await (0, station_service_1.skipStation)(station.ownerId, station.id);
        res.json({ status: 'ok' });
    }));
    router.get('/admin/engine-events', (0, common_1.requirePermissions)([permissions_1.Permission.ENGINE_EVENTS_READ_ALL]), (0, common_1.asyncRoute)(async (req, res) => {
        const query = engineEventListSchema.parse(req.query);
        res.json(await prisma_1.prisma.engineEvent.findMany({
            where: {
                ...(query.stationId ? { stationId: query.stationId } : {}),
                ...(query.type ? { type: query.type } : {}),
                ...(query.status ? { status: query.status } : {}),
            },
            orderBy: { createdAt: 'desc' },
            skip: query.offset,
            take: query.limit,
        }));
    }));
    return router;
}
