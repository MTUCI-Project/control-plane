import { env } from '../../config/env';
import { apiError } from '../../http/errors/ApiError';
import { prisma } from '../../lib/prisma';
import { radioEngine } from './engine.client';
import { upsertEngineStation } from './playback.service';
import {
    defaultAnnouncementProfile,
    defaultTransitionDefaults,
    engineMount,
    ensureStationOwner,
    publicStreamUrl,
    stationModel,
    uniqueSlug,
} from './station.shared';

export async function listStations(userId: string) {
    return prisma.station.findMany({
        where: { ownerId: userId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: { activePlaylist: true },
    });
}

export async function getStationById(userId: string, stationId: string) {
    const station = await prisma.station.findFirst({
        where: { id: stationId, ownerId: userId, deletedAt: null },
        include: { activePlaylist: true },
    });
    if (!station) throw apiError(404, 'STATION_NOT_FOUND', 'Station not found');
    return station;
}

export async function getPublicStationBySlug(slug: string) {
    const station = await prisma.station.findFirst({
        where: { slug, deletedAt: null, isPublic: true },
        select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            genre: true,
            desiredState: true,
            streamUrl: true,
            runtimeSnapshot: true,
        },
    });
    if (!station) throw apiError(404, 'STATION_NOT_FOUND', 'Station not found');
    return station;
}

export async function getStationRuntime(userId: string, stationId: string) {
    const station = await ensureStationOwner(stationId, userId);

    return {
        desiredState: station.desiredState,
        runtime:
            typeof station.runtimeSnapshot === 'object'
                ? station.runtimeSnapshot
                : {},
    };
}

export async function createStation(userId: string, input: any) {
    const count = await prisma.station.count({
        where: { ownerId: userId, deletedAt: null },
    });
    if (count >= env.STATION_LIMIT_PER_USER) {
        throw apiError(
            403,
            'STATION_LIMIT_EXCEEDED',
            'Station limit exceeded',
            { limit: env.STATION_LIMIT_PER_USER },
        );
    }

    const slug = await uniqueSlug(input.name, input.slug);
    const station = await stationModel.create({
        data: {
            ownerId: userId,
            name: input.name,
            slug,
            description: input.description ?? null,
            genre: input.genre ?? null,
            timezone: input.timezone ?? 'Europe/Moscow',
            isPublic: input.isPublic ?? true,
            playbackMode: input.playbackMode ?? 'sequential',
            outputBitrateKbps: input.output?.bitrateKbps ?? 192,
            transitionDefaults:
                input.transitionDefaults ?? defaultTransitionDefaults,
            announcementProfile:
                input.announcementProfile ?? defaultAnnouncementProfile,
            mount: undefined,
        },
    });

    return stationModel.update({
        where: { id: station.id },
        data: {
            mount: engineMount(station.id),
            streamUrl: publicStreamUrl(station),
        },
    });
}

export async function updateStation(
    userId: string,
    stationId: string,
    input: any,
) {
    const station = await ensureStationOwner(stationId, userId);
    const slug =
        input.slug || input.name
            ? await uniqueSlug(
                  input.name ?? station.name,
                  input.slug,
                  station.id,
              )
            : station.slug;

    const updated = await stationModel.update({
        where: { id: station.id },
        data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined
                ? { description: input.description ?? null }
                : {}),
            ...(input.genre !== undefined
                ? { genre: input.genre ?? null }
                : {}),
            ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
            ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
            ...(input.playbackMode !== undefined
                ? { playbackMode: input.playbackMode }
                : {}),
            ...(input.output?.bitrateKbps !== undefined
                ? { outputBitrateKbps: input.output.bitrateKbps }
                : {}),
            ...(input.transitionDefaults !== undefined
                ? { transitionDefaults: input.transitionDefaults }
                : {}),
            ...(input.announcementProfile !== undefined
                ? { announcementProfile: input.announcementProfile }
                : {}),
            slug,
        },
    });

    await stationModel.update({
        where: { id: updated.id },
        data: { streamUrl: publicStreamUrl(updated) },
    });

    if (updated.desiredState === 'on_air') {
        await upsertEngineStation(updated.id);
    }

    return updated;
}

export async function deleteStation(userId: string, stationId: string) {
    const station = await ensureStationOwner(stationId, userId);
    await stationModel.update({
        where: { id: station.id },
        data: { deletedAt: new Date(), desiredState: 'stopped' },
    });
    await radioEngine.deleteStation(station.id).catch(() => undefined);
}
