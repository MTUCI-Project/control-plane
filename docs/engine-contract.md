# Radio-engine HTTP contract

Control-plane является источником бизнес-данных, а `radio-engine` — runtime worker. Engine API вызывается из `src/domain/radio/engine.client.ts`.

## Station upsert

`PUT /v1/stations/{stationId}`

```json
{
  "name": "Main Radio",
  "description": "Optional",
  "genre": "Various",
  "public": true,
  "mount": "/stations/{stationId}",
  "output": { "bitrateKbps": 192 },
  "transitionDefaults": {
    "type": "crossfade",
    "durationMs": 2500,
    "curve": "equal_power"
  },
  "announcementProfile": {},
  "correlationId": "optional"
}
```

## Queue replace

`PUT /v1/stations/{stationId}/queue`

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

Compatibility rule: не добавлять неизвестные top-level поля в `tracks[]`. В частности, `durationMs` нельзя отправлять рядом с `itemId/media/title/artist`, иначе текущий engine отвечает `400 invalid_json`.

## Playback commands

- `POST /v1/stations/{stationId}/play`
- `POST /v1/stations/{stationId}/stop`
- `POST /v1/stations/{stationId}/skip`

Body:

```json
{ "correlationId": "optional" }
```

## Announcements

`POST /v1/stations/{stationId}/announcements`

```json
{
  "commandId": "...",
  "media": {
    "bucket": "oncast-media",
    "objectKey": "announcements/.../file.mp3",
    "versionId": null
  },
  "title": "Station announcement",
  "metadata": {},
  "correlationId": "optional"
}
```
