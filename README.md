# Oncast Control Plane

`control-plane` — backend управления онлайн-радио Oncast. Он владеет пользователями, RBAC, станциями, плейлистами, расписаниями, media metadata и командами воспроизведения. Аудио в реальном времени исполняет отдельный `radio-engine`: control-plane создает станции в engine, отправляет короткое окно очереди, команды `play/stop/skip`, объявления и обрабатывает события из Redis Streams.

## Быстрый старт

```bash
npm install
docker compose -f docker-compose.dev.yml up -d
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

Полезные адреса:

- API: `http://localhost:3000`
- Swagger в dev: `http://localhost:3000/docs`
- MinIO console: `http://localhost:9001`
- RedisInsight: `http://localhost:8001`
- Adminer: `http://localhost:8080`

Тесты и сборка:

```bash
npm test -- --run
npm run build
```

## Конфигурация

- `DATABASE_URL` — PostgreSQL для пользователей, RBAC, станций, плейлистов и событий.
- `REDIS_HOST`, `REDIS_PORT` — Redis Streams для событий `radio-engine` и TTS.
- `MINIO_*` — S3-compatible storage для треков и объявлений.
- `RADIO_ENGINE_URL`, `RADIO_ENGINE_TOKEN` — HTTP API media worker.
- `PUBLIC_STREAM_BASE_URL` — публичная база Icecast stream URL.
- `JWT_*` — access/refresh токены.
- `SEED_*` — dev-пользователи и роли.

## Архитектура

Control-plane хранит долгоживущую бизнес-модель. Radio-engine остается stateless worker-ом: после рестарта backend заново применяет активные станции и очереди.

Поток управления:

1. Пользователь создает станцию, плейлист и загружает аудио в MinIO.
2. Backend выбирает активный плейлист и отправляет в engine максимум 5 следующих треков.
3. Engine отдает MP3 source-поток в Icecast и пишет события в Redis Stream `radio.events`.
4. Control-plane читает события `queue.low`, `track.finished`, `media.failure` и пополняет очередь новой revision.
5. TTS-запросы пишутся в `tts.requests`; готовые/ошибочные результаты читаются из `tts.events`.

## RBAC

Permission keys — единый источник прав для routes, seed и админского API.

Роли из seed:

- `admin`: все permissions.
- `moderator`: чтение пользователей, deleted users, ban/unban, чтение ролей/permissions, просмотр всех станций, плейлистов и engine events.
- `user`: действия только со своими ресурсами: станции, плейлисты, расписания, playback, объявления.

Ключевые permissions:

- Users: `users.read`, `users.read_deleted`, `users.ban`, `users.manage`
- Roles: `roles.read`, `roles.manage`, `roles.assign`, `permissions.read`
- Stations: `stations.read`, `stations.create`, `stations.update`, `stations.delete`, `stations.playback`, `stations.read_all`, `stations.manage_all`
- Playlists: `playlists.read`, `playlists.manage`, `playlists.read_all`, `playlists.manage_all`
- Radio ops: `schedules.manage`, `announcements.manage`, `announcements.manage_all`
- Engine events: `engine_events.read`, `engine_events.read_all`

## Пользовательское API

Auth:

- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`

Пользователь:

- `GET /users/me`
- `GET /users/:id`

Станции и эфир:

- `GET /public/stations/:slug`
- `GET /stations`
- `POST /stations`
- `GET /stations/:id`
- `PATCH /stations/:id`
- `DELETE /stations/:id`
- `POST /stations/:id/start`
- `POST /stations/:id/stop`
- `POST /stations/:id/skip`

Плейлисты, расписания, объявления:

- `GET /stations/:id/playlists`
- `POST /stations/:id/playlists`
- `PATCH /playlists/:id`
- `DELETE /playlists/:id`
- `POST /playlists/:id/items/upload`
- `PATCH /playlists/:id/items/reorder`
- `GET /stations/:id/schedule/daily`
- `PUT /stations/:id/schedule/daily`
- `POST /stations/:id/announcements/audio`
- `POST /stations/:id/announcements/tts`
- `GET /announcements/:id`

Пример создания станции:

```bash
curl -X POST http://localhost:3000/stations \
  -H 'Content-Type: application/json' \
  -H 'Cookie: accessToken=...' \
  -d '{
    "name": "Main Radio",
    "genre": "Various",
    "playbackMode": "sequential",
    "output": { "bitrateKbps": 192 },
    "transitionDefaults": {
      "type": "crossfade",
      "durationMs": 2500,
      "curve": "equal_power"
    },
    "announcementProfile": {
      "musicGainDb": -12,
      "announcementGainDb": 0,
      "attackMs": 180,
      "releaseMs": 450,
      "lowCutHz": 250,
      "highCutHz": 3500,
      "low": { "enabled": false, "gainDb": 0 },
      "mid": { "enabled": false, "gainDb": 0 },
      "high": { "enabled": false, "gainDb": 0 },
      "limiterThresholdDb": -1
    }
  }'
```

## Admin API

Admin API предназначен для будущей админ-панели и закрыт permissions.

- `GET /admin/users`
- `GET /admin/users/:id`
- `POST /admin/users/:id/ban`
- `POST /admin/users/:id/unban`
- `DELETE /admin/users/:id`
- `POST /admin/users/:id/restore`
- `GET /admin/roles`
- `GET /admin/permissions`
- `POST /admin/users/:id/roles`
- `DELETE /admin/users/:id/roles/:roleId`
- `GET /admin/stations`
- `GET /admin/stations/:id`
- `PATCH /admin/stations/:id`
- `DELETE /admin/stations/:id`
- `POST /admin/stations/:id/start`
- `POST /admin/stations/:id/stop`
- `POST /admin/stations/:id/skip`
- `GET /admin/engine-events`

## Radio-engine contract

Control-plane использует HTTP API engine:

- `PUT /v1/stations/{stationId}` — создать/обновить runtime-станцию.
- `PUT /v1/stations/{stationId}/queue` — заменить короткую очередь с монотонной `revision`.
- `POST /v1/stations/{stationId}/play`
- `POST /v1/stations/{stationId}/stop`
- `POST /v1/stations/{stationId}/skip`
- `POST /v1/stations/{stationId}/announcements`

Станция хранит engine-настройки:

- `output.bitrateKbps`
- `transitionDefaults.type/durationMs/curve`
- `announcementProfile` для ducking/EQ/limiter объявлений.

Очередь всегда ограничена пятью треками, потому что engine хранит текущий трек отдельно и небольшое runtime-окно.
