# HTTP contracts

Эта страница фиксирует основные DTO, которые фронт использует чаще всего. Полная machine-readable версия находится в Swagger `/docs` и `src/generated/swagger.json`.

## ErrorEnvelopeDTO

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request body",
    "details": {},
    "requestId": "..."
  }
}
```

Клиенту стоит показывать `message`, а `code` использовать для ветвления UI.

## CurrentTrackDTO

```json
{
  "itemId": "e65bc79a-de5e-4084-92d9-2206efd7f61f",
  "title": "Elton Britt - Uranium Fever",
  "artist": "Elton Britt",
  "startedAt": "2026-07-03T00:10:47.054Z",
  "durationMs": 120000,
  "elapsedMs": 22035,
  "progress": 0.183625,
  "metadata": {
    "playlistId": "...",
    "stationId": "..."
  }
}
```

`durationMs` может прийти из Redis event payload, из `metadata.durationMs` или добраться из `PlaylistItem` в БД. `progress` равен `elapsedMs / durationMs`, ограничен максимумом `1`; если длительности нет, оба поля остаются безопасными: `durationMs: null`, `progress: null`.

## StationRuntimeDTO

```json
{
  "stationId": "...",
  "desiredState": "on_air",
  "state": "playing",
  "streamUrl": "http://localhost:8000/radio.mp3",
  "currentTrack": null,
  "previousTrack": null,
  "queueLength": 4,
  "queue": [],
  "visibleError": null,
  "lastEvent": "track.started",
  "updatedAt": "2026-07-03T00:10:47.054Z",
  "source": "redis"
}
```

`source`:

- `redis` — данные найдены по свежим событиям `radio-engine`.
- `snapshot` — fallback из `Station.runtimeSnapshot`.
- `none` — runtime пока не найден.

## LibraryTrackDTO

```json
{
  "id": "...",
  "playlistId": "...",
  "stationId": "...",
  "stationName": "Main Radio",
  "stationSlug": "main-radio",
  "playlistName": "Morning",
  "position": 1,
  "title": "Track title",
  "artist": "Artist",
  "durationMs": 120000,
  "mimeType": "audio/mpeg",
  "sizeBytes": 1234567,
  "bucket": "oncast-media",
  "objectKey": "stations/.../track.mp3",
  "versionId": null,
  "metadata": {},
  "createdAt": "2026-07-03T00:00:00.000Z",
  "updatedAt": "2026-07-03T00:00:00.000Z"
}
```

## QueueDTO

```json
{
  "stationId": "...",
  "playlistId": "...",
  "items": [
    {
      "id": "...",
      "playlistId": "...",
      "position": 1,
      "title": "Track title",
      "artist": "Artist",
      "durationMs": 120000
    }
  ]
}
```

`PATCH /stations/:stationId/queue/reorder` требует полный список item ids без пропусков и дублей:

```json
{ "itemIds": ["item-1", "item-2", "item-3"] }
```

`POST /stations/:stationId/queue/shuffle` возвращает:

```json
{
  "status": "ok",
  "seed": "random-uuid",
  "itemIds": ["item-3", "item-1", "item-2"]
}
```

Seed генерируется backend-ом случайно; клиент не задает seed.

## Control-plane -> radio-engine queue contract

`radio-engine` строго валидирует JSON и не принимает неизвестные поля. Поэтому в `PUT /v1/stations/{stationId}/queue` отправляется только engine-compatible payload:

```json
{
  "revision": 42,
  "tracks": [
    {
      "itemId": "...",
      "media": {
        "bucket": "oncast-media",
        "objectKey": "stations/.../track.mp3",
        "versionId": null
      },
      "title": "Track title",
      "artist": "Artist",
      "metadata": {
        "stationId": "...",
        "playlistId": "...",
        "durationMs": "120000"
      },
      "transitionIn": {
        "type": "crossfade",
        "durationMs": 2500
      }
    }
  ],
  "correlationId": "optional"
}
```

Важно: top-level `durationMs` внутри `tracks[]` не отправляется, потому что текущий `radio-engine` возвращает `invalid_json` на неизвестное поле. Для now-playing длительность хранится в БД и дополнительно передается в `metadata.durationMs` строкой, если engine включит metadata в events.
