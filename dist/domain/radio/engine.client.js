"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.radioEngine = exports.RadioEngineClient = void 0;
const env_1 = require("../../config/env");
class RadioEngineClient {
    baseUrl;
    constructor(baseUrl = env_1.env.RADIO_ENGINE_URL) {
        this.baseUrl = baseUrl;
    }
    async request(method, path, body) {
        const headers = {};
        if (body !== undefined)
            headers['Content-Type'] = 'application/json';
        if (env_1.env.RADIO_ENGINE_TOKEN) {
            headers.Authorization = `Bearer ${env_1.env.RADIO_ENGINE_TOKEN}`;
        }
        const response = await fetch(new URL(path, this.baseUrl), {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        if (!response.ok) {
            const text = await response.text();
            throw new Error(`radio-engine ${method} ${path} failed: ${response.status} ${text}`);
        }
        if (response.status === 204)
            return undefined;
        return (await response.json());
    }
    upsertStation(stationId, body) {
        return this.request('PUT', `/v1/stations/${stationId}`, body);
    }
    deleteStation(stationId) {
        return this.request('DELETE', `/v1/stations/${stationId}`);
    }
    replaceQueue(params) {
        return this.request('PUT', `/v1/stations/${params.stationId}/queue`, {
            revision: params.revision,
            tracks: params.tracks,
            correlationId: params.correlationId,
        });
    }
    play(stationId, correlationId) {
        return this.request('POST', `/v1/stations/${stationId}/play`, {
            correlationId,
        });
    }
    stop(stationId, correlationId) {
        return this.request('POST', `/v1/stations/${stationId}/stop`, {
            correlationId,
        });
    }
    skip(stationId, correlationId) {
        return this.request('POST', `/v1/stations/${stationId}/skip`, {
            correlationId,
        });
    }
    addAnnouncement(params) {
        return this.request('POST', `/v1/stations/${params.stationId}/announcements`, {
            commandId: params.commandId,
            media: params.media,
            title: params.title,
            metadata: params.metadata ?? {},
            correlationId: params.correlationId,
        });
    }
    getStation(stationId) {
        return this.request('GET', `/v1/stations/${stationId}`);
    }
}
exports.RadioEngineClient = RadioEngineClient;
exports.radioEngine = new RadioEngineClient();
