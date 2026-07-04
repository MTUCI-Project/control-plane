import { prisma } from '../../lib/prisma';
import { ensureStationOwner, stationModel } from './station.shared';

export function currentMinuteInTimezone(timezone: string) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).formatToParts(new Date());
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    return hour * 60 + minute;
}

export async function resolveScheduledPlaylist(stationId: string) {
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (!station) return null;
    const slots = await prisma.dailyScheduleSlot.findMany({
        where: { stationId },
        orderBy: { startMinute: 'asc' },
    });
    if (!slots.length) return null;
    const nowMinute = currentMinuteInTimezone(station.timezone);
    return (
        [...slots].reverse().find((slot) => slot.startMinute <= nowMinute) ??
        slots[slots.length - 1]
    ).playlistId;
}

export async function applyScheduleIfOnAir(stationId: string) {
    const station = await stationModel.findUnique({ where: { id: stationId } });
    if (!station || station.desiredState !== 'on_air') return false;
    const scheduled = await resolveScheduledPlaylist(stationId);
    if (scheduled && scheduled !== station.activePlaylistId) {
        await stationModel.update({
            where: { id: stationId },
            data: { activePlaylistId: scheduled, shuffleCursor: null },
        });
        return true;
    }
    return false;
}

export async function getDailySchedule(userId: string, stationId: string) {
    await ensureStationOwner(stationId, userId);
    return prisma.dailyScheduleSlot.findMany({
        where: { stationId },
        orderBy: { startMinute: 'asc' },
        include: { playlist: true },
    });
}
