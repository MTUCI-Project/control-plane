import { env } from '../../config/env';

export type EngineMediaRef = {
    bucket: string;
    objectKey: string;
    versionId?: string | null;
};

export type EngineTrack = {
    itemId: string;
    media: EngineMediaRef;
    title?: string | null;
    artist?: string | null;
    metadata?: Record<string, string>;
    transitionIn?: {
        type: 'cut' | 'fade' | 'crossfade';
        durationMs?: number;
        curve?: string;
    };
};

export function toEngineTrackPayload(track: EngineTrack): EngineTrack {
    return {
        itemId: track.itemId,
        media: {
            bucket: track.media.bucket,
            objectKey: track.media.objectKey,
            versionId: track.media.versionId,
        },
        title: track.title,
        artist: track.artist,
        metadata: track.metadata ?? {},
        transitionIn: track.transitionIn
            ? {
                  type: track.transitionIn.type,
                  durationMs: track.transitionIn.durationMs,
                  curve: track.transitionIn.curve,
              }
            : undefined,
    };
}

export type EngineStationRequest = {
    name: string;
    description?: string | null;
    genre?: string | null;
    public?: boolean;
    mount?: string | null;
    output?: { bitrateKbps?: number };
    transitionDefaults?: {
        type: 'cut' | 'fade' | 'crossfade';
        durationMs?: number;
        curve?: string;
    };
    announcementProfile?: Record<string, unknown>;
    correlationId?: string;
};

export class RadioEngineClient {
    constructor(private readonly baseUrl = env.RADIO_ENGINE_URL) {}

    private async request<T>(
        method: string,
        path: string,
        body?: unknown,
    ): Promise<T> {
        const headers: Record<string, string> = {};
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        if (env.RADIO_ENGINE_TOKEN) {
            headers.Authorization = `Bearer ${env.RADIO_ENGINE_TOKEN}`;
        }
        const response = await fetch(new URL(path, this.baseUrl), {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        if (!response.ok) {
            const text = await response.text();
            throw new Error(
                `radio-engine ${method} ${path} failed: ${response.status} ${text}`,
            );
        }
        if (response.status === 204) return undefined as T;

        const text = await response.text();
        if (!text || text.trim() === '') {
            return undefined as T;
        }

        return JSON.parse(text) as T;
    }

    upsertStation(stationId: string, body: EngineStationRequest) {
        return this.request<any>('PUT', `/v1/stations/${stationId}`, body);
    }

    deleteStation(stationId: string) {
        return this.request<void>('DELETE', `/v1/stations/${stationId}`);
    }

    replaceQueue(params: {
        stationId: string;
        revision: number;
        tracks: EngineTrack[];
        correlationId?: string;
    }) {
        return this.request<any>(
            'PUT',
            `/v1/stations/${params.stationId}/queue`,
            {
                revision: params.revision,
                tracks: params.tracks.map(toEngineTrackPayload),
                correlationId: params.correlationId,
            },
        );
    }

    play(stationId: string, correlationId?: string) {
        return this.request<void>('POST', `/v1/stations/${stationId}/play`, {
            correlationId,
        });
    }

    stop(stationId: string, correlationId?: string) {
        return this.request<void>('POST', `/v1/stations/${stationId}/stop`, {
            correlationId,
        });
    }

    skip(stationId: string, correlationId?: string) {
        return this.request<void>('POST', `/v1/stations/${stationId}/skip`, {
            correlationId,
        });
    }

    addAnnouncement(params: {
        stationId: string;
        commandId: string;
        media: EngineMediaRef;
        title?: string | null;
        metadata?: Record<string, string>;
        correlationId?: string;
    }) {
        return this.request<any>(
            'POST',
            `/v1/stations/${params.stationId}/announcements`,
            {
                commandId: params.commandId,
                media: params.media,
                title: params.title,
                metadata: params.metadata ?? {},
                correlationId: params.correlationId,
            },
        );
    }

    getStation(stationId: string) {
        return this.request<any>('GET', `/v1/stations/${stationId}`);
    }
}

export const radioEngine = new RadioEngineClient();
