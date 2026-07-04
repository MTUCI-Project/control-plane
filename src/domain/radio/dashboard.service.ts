import { prisma } from '../../lib/prisma';
import { apiError } from '../../http/errors/ApiError';
import { getStationRuntimeForOwner } from './nowPlaying.service';
import type { StationDashboardDTO } from '../../http/dto/radio.dto';

export async function getStationDashboard(
    userId: string,
    stationId: string,
): Promise<StationDashboardDTO> {
    const station = await prisma.station.findFirst({
        where: { id: stationId, ownerId: userId, deletedAt: null },
        include: {
            activePlaylist: {
                include: { items: { orderBy: { position: 'asc' } } },
            },
        },
    });

    if (!station) throw apiError(404, 'STATION_NOT_FOUND', 'Station not found');

    const [runtime, dailySchedule, playlistsCount, tracksCount, announcementsCount] =
        await Promise.all([
            getStationRuntimeForOwner(userId, station.id),
            prisma.dailyScheduleSlot.findMany({
                where: { stationId: station.id },
                orderBy: { startMinute: 'asc' },
                include: { playlist: true },
            }),
            prisma.playlist.count({
                where: { stationId: station.id, deletedAt: null },
            }),
            prisma.playlistItem.count({
                where: { playlist: { stationId: station.id, deletedAt: null } },
            }),
            prisma.announcementJob.count({ where: { stationId: station.id } }),
        ]);

    return {
        station,
        runtime,
        activePlaylist: station.activePlaylist,
        dailySchedule,
        stats: { playlistsCount, tracksCount, announcementsCount },
    };
}
