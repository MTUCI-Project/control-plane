# Radio-engine events

`radio-engine` пишет runtime events в Redis Stream, заданный переменной `ENGINE_EVENTS_STREAM` (`radio.events` по умолчанию). Control-plane читает stream двумя путями:

1. Background consumer в `runtime.service.ts` сохраняет события в `EngineEvent` и обновляет `Station.runtimeSnapshot`.
2. HTTP/WS runtime API делает reverse scan Redis Stream и ищет свежий now-playing state.

## Common fields

События ожидаются как Redis fields:

| Field | Назначение |
| --- | --- |
| `eventId` | Уникальный id события. Используется для идемпотентности в БД. |
| `type` | Тип события: `track.started`, `queue.low` и т.д. |
| `stationId` | ID станции control-plane / engine station. |
| `timestamp` или `occurredAt` | ISO datetime события. |
| `payload` | JSON payload. |
| `correlationId` | Optional id команды control-plane. |
| `instanceId` | Optional id engine instance. |
| `sequence` | Optional monotonic sequence от engine. |

## Events used by runtime

### `track.started` / `track.playing`

Ставит `state=playing` и текущий трек.

```json
{
  "track": {
    "itemId": "...",
    "title": "Track title",
    "artist": "Artist",
    "startedAt": "2026-07-03T00:10:47.054Z",
    "metadata": {
      "stationId": "...",
      "playlistId": "...",
      "durationMs": "120000"
    }
  }
}
```

`durationMs` может быть top-level в event payload, внутри `track`, внутри `track.metadata`, либо добирается из БД по `itemId`. В HTTP queue payload для engine top-level `durationMs` не отправляется, потому engine сейчас его не принимает.

### `track.finished`

Очищает `currentTrack`, переносит трек в `previousTrack`, может вызвать refill очереди.

```json
{ "track": { "itemId": "...", "title": "Track title" } }
```

### `queue.low`

Служебное событие: не сбрасывает текущий трек, но обновляет `queueLength` и вызывает refill.

```json
{ "remaining": 2 }
```

### `queue.updated`

Обновляет queue hints, не сбрасывает текущий трек.

```json
{ "tracks": [{ "itemId": "..." }], "queueLength": 5 }
```

### `station.started`

Ставит `state=playing`, но не создает текущий трек без `track.started`.

### `station.stopped`

Ставит `state=stopped` и очищает `currentTrack`.

### `media.failure`

Сбрасывает текущий трек, формирует frontend-visible ошибку и вызывает refill.

```json
{
  "code": "DECODE_FAILED",
  "message": "Track could not be decoded",
  "track": {
    "itemId": "...",
    "title": "Broken file"
  }
}
```

Backend санитайзит ошибку до:

```json
{
  "code": "DECODE_FAILED",
  "message": "Track could not be decoded",
  "itemId": "...",
  "title": "Broken file",
  "occurredAt": "2026-07-03T00:10:49.000Z"
}
```

Stack traces и внутренние детали engine не отдаются фронту.

## Refill behavior

Control-plane вызывает `refillQueue(station.id)` на:

- `queue.low`
- `track.finished`
- `media.failure`

`refillQueue` увеличивает `queueRevision`, строит окно до 5 треков из active playlist и отправляет `PUT /v1/stations/{stationId}/queue` в engine.

## Now-playing search rules

Reverse scan Redis Stream:

- игнорирует нерелевантные события;
- сохраняет hints от `queue.low` и `queue.updated`;
- `track.started`/`track.playing` выбирает как текущий трек;
- терминальные `track.finished`, `station.stopped`, `media.failure` означают отсутствие текущего трека;
- если Redis ничего не дал, runtime API берет fallback из `Station.runtimeSnapshot`.
