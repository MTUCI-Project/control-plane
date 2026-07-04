import { createHash } from 'crypto';
import type { IncomingMessage, Server } from 'http';
import type { Duplex } from 'stream';

import { logger } from '../../config/logger';
import { Permission } from '../../domain/auth/permissions';
import { getPrincipalPermissions } from '../../domain/auth/principal';
import { verifyAccessToken } from '../../domain/auth/token.service';
import { prisma } from '../../lib/prisma';
import {
    getPublicStationRuntimeBySlug,
    getStationRuntimeForOwner,
} from '../../domain/radio/nowPlaying.service';
import type { RadioWsMessageDTO, StationRuntimeDTO } from '../dto/radio.dto';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

type RadioWsClient = {
    socket: Duplex;
    stationId?: string;
    slug?: string;
    userId?: string;
    isPublic: boolean;
    lastErrorKey?: string;
};

function parseCookies(header?: string) {
    const result: Record<string, string> = {};
    for (const part of (header ?? '').split(';')) {
        const [key, ...rest] = part.trim().split('=');
        if (!key || !rest.length) continue;
        result[key] = decodeURIComponent(rest.join('='));
    }
    return result;
}

function readAccessToken(req: IncomingMessage, url: URL) {
    const queryToken = url.searchParams.get('token');
    if (queryToken?.trim()) return queryToken.trim();
    return parseCookies(req.headers.cookie).accessToken ?? null;
}

function writeHttpError(socket: Duplex, status: number, message: string) {
    socket.write(
        `HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
    );
    socket.destroy();
}

function acceptWebSocket(req: IncomingMessage, socket: Duplex) {
    const key = String(req.headers['sec-websocket-key'] ?? '');
    if (!key) {
        writeHttpError(socket, 400, 'Bad Request');
        return false;
    }

    const accept = createHash('sha1')
        .update(key + WS_GUID)
        .digest('base64');

    socket.write(
        [
            'HTTP/1.1 101 Switching Protocols',
            'Upgrade: websocket',
            'Connection: Upgrade',
            `Sec-WebSocket-Accept: ${accept}`,
            '\r\n',
        ].join('\r\n'),
    );
    return true;
}

function encodeFrame(payload: string) {
    const data = Buffer.from(payload);
    if (data.length < 126) {
        return Buffer.concat([Buffer.from([0x81, data.length]), data]);
    }
    if (data.length < 65536) {
        const header = Buffer.alloc(4);
        header[0] = 0x81;
        header[1] = 126;
        header.writeUInt16BE(data.length, 2);
        return Buffer.concat([header, data]);
    }

    const header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(data.length), 2);
    return Buffer.concat([header, data]);
}

function sendJson(socket: Duplex, message: RadioWsMessageDTO) {
    if (socket.destroyed || !socket.writable) return;
    socket.write(encodeFrame(JSON.stringify(message)));
}

function errorKey(runtime: StationRuntimeDTO) {
    const error = runtime.visibleError;
    if (!error) return null;
    return [
        error.code,
        error.message,
        error.itemId ?? '',
        error.occurredAt ?? '',
    ].join('|');
}

async function loadRuntime(client: RadioWsClient) {
    if (client.isPublic) {
        return getPublicStationRuntimeBySlug(client.slug!);
    }
    return getStationRuntimeForOwner(client.userId!, client.stationId!);
}

async function sendRuntime(client: RadioWsClient) {
    const runtime = await loadRuntime(client);
    sendJson(client.socket, {
        type: 'runtime',
        stationId: runtime.stationId,
        data: runtime,
    });

    const key = errorKey(runtime);
    if (runtime.visibleError && key && key !== client.lastErrorKey) {
        client.lastErrorKey = key;
        sendJson(client.socket, {
            type: 'station.error',
            stationId: runtime.stationId,
            error: runtime.visibleError,
        });
    }
}

async function authenticateOwner(req: IncomingMessage, url: URL) {
    const token = readAccessToken(req, url);
    if (!token) throw new Error('Missing access token');
    const payload = await verifyAccessToken(token);

    const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, deletedAt: true },
    });
    if (!user || user.deletedAt) throw new Error('User not found');

    const permissions = await getPrincipalPermissions({ id: user.id });
    if (!permissions.includes(Permission.RUNTIME_READ)) {
        throw new Error(`Missing permission: ${Permission.RUNTIME_READ}`);
    }

    return user.id;
}

async function buildClient(req: IncomingMessage): Promise<RadioWsClient | null> {
    const url = new URL(req.url ?? '/', 'http://localhost');

    const ownerMatch = url.pathname.match(/^\/ws\/stations\/([^/]+)\/runtime$/);
    if (ownerMatch) {
        return {
            socket: undefined as unknown as Duplex,
            stationId: ownerMatch[1],
            userId: await authenticateOwner(req, url),
            isPublic: false,
        };
    }

    const publicMatch = url.pathname.match(
        /^\/ws\/public\/stations\/([^/]+)\/runtime$/,
    );
    if (publicMatch) {
        return {
            socket: undefined as unknown as Duplex,
            slug: publicMatch[1],
            isPublic: true,
        };
    }

    return null;
}

export function attachRadioWebSocketServer(server: Server) {
    const clients = new Set<RadioWsClient>();

    server.on('upgrade', (req, socket) => {
        void (async () => {
            const client = await buildClient(req);
            if (!client) {
                writeHttpError(socket, 404, 'Not Found');
                return;
            }

            if (!acceptWebSocket(req, socket)) return;

            client.socket = socket;
            clients.add(client);

            sendJson(socket, {
                type: 'hello',
                stationId: client.stationId ?? client.slug ?? '',
                public: client.isPublic,
            });

            socket.on('close', () => clients.delete(client));
            socket.on('error', () => clients.delete(client));
            socket.on('data', (buffer) => {
                // Close frames from browsers start with opcode 0x8. No inbound commands are needed yet.
                if ((buffer[0] & 0x0f) === 0x08) {
                    clients.delete(client);
                    socket.end();
                }
            });

            await sendRuntime(client);
        })().catch((err) => {
            logger.warn({ err }, 'WebSocket upgrade rejected');
            writeHttpError(socket, 401, 'Unauthorized');
        });
    });

    const interval = setInterval(() => {
        for (const client of [...clients]) {
            void sendRuntime(client).catch((err) => {
                logger.warn({ err }, 'WebSocket runtime push failed');
                clients.delete(client);
                client.socket.destroy();
            });
        }
    }, 1000);
    interval.unref();

    return () => {
        clearInterval(interval);
        for (const client of clients) {
            client.socket.destroy();
        }
        clients.clear();
    };
}
