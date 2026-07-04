# WebSocket runtime

WebSocket нужен фронту для текущего трека, прогресса, состояния станции и ошибок, которые можно показать пользователю.

## URLs

- Private station runtime: `ws://localhost:3000/ws/stations/:id/runtime`
- Public station runtime: `ws://localhost:3000/ws/public/stations/:slug/runtime`

Для production используйте `wss://` на том же host, где развернут API.

## Auth

Public endpoint не требует авторизации, но доступен только для публичных станций.

Private endpoint требует permission `runtime.read`, валидный access token и ownership станции. Token можно передать двумя способами:

1. Cookie `accessToken`, если клиент открывает WS с того же origin и cookies включены.
2. Query parameter `?token=...`, если фронту проще явно передать токен.

Если токена нет, он невалиден, пользователь удалён, нет `runtime.read`, либо станция не принадлежит пользователю, handshake завершается `401 Unauthorized` или последующий runtime push закрывает соединение после ошибки доступа.

## Server messages

После подключения:

```json
{ "type": "hello", "stationId": "...", "public": false }
```

Примерно раз в секунду:

```json
{
  "type": "runtime",
  "stationId": "...",
  "data": {
    "stationId": "...",
    "desiredState": "on_air",
    "state": "playing",
    "streamUrl": "http://localhost:8000/radio.mp3",
    "currentTrack": {
      "itemId": "...",
      "title": "Track title",
      "artist": "Artist",
      "startedAt": "2026-07-03T00:10:47.054Z",
      "durationMs": 120000,
      "elapsedMs": 22035,
      "progress": 0.183625,
      "metadata": {}
    },
    "previousTrack": null,
    "queueLength": 4,
    "queue": [],
    "visibleError": null,
    "lastEvent": "track.started",
    "updatedAt": "2026-07-03T00:10:47.054Z",
    "source": "redis"
  }
}
```

Если появляется новая frontend-visible ошибка, сервер дополнительно отправляет отдельное событие:

```json
{
  "type": "station.error",
  "stationId": "...",
  "error": {
    "code": "DECODE_FAILED",
    "message": "Track could not be decoded",
    "itemId": "...",
    "title": "Broken file",
    "occurredAt": "2026-07-03T00:10:49.000Z"
  }
}
```

`station.error` дедуплицируется по `code`, `message`, `itemId`, `occurredAt`, чтобы фронт не показывал один и тот же toast каждую секунду.

## Client behavior

Рекомендуемая логика фронта:

- Рендерить плеер из последнего `runtime` сообщения.
- Для progress bar использовать `currentTrack.progress`, а если WS временно отвалился — локально инкрементировать прогресс от `startedAt` и `durationMs`.
- Показывать `station.error` как toast/banner, но не раскрывать технические stack traces: backend уже санитайзит ошибку.
- При закрытии сокета делать reconnect с backoff, например 1s → 2s → 5s → 10s.

## Inbound messages

Сейчас inbound-команды от клиента не поддерживаются. Управление эфиром остается в HTTP API (`start`, `stop`, `skip`, queue endpoints). Close frames корректно обрабатываются.
