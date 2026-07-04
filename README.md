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
- Swagger в dev: `http://localhost:3000/docs` (генерируется tsoa из `src/http/controllers/*.ts`)
- MinIO console: `http://localhost:9001`
- RedisInsight: `http://localhost:8001`
- Adminer: `http://localhost:8080`

Тесты и сборка:

```bash
npm test -- --run
npm run build
```

## Документация

Подробные контракты вынесены в `docs/`:

- [API overview](./docs/api.md) — HTTP endpoints для фронта, публичного плеера и админки.
- [HTTP contracts](./docs/contracts.md) — DTO, примеры request/response и совместимость с `radio-engine`.
- [WebSocket runtime](./docs/websocket.md) — realtime текущего трека, прогресса и ошибок станции.
- [RBAC](./docs/rbac.md) — роли, permissions и ownership rules.
- [Rate limits](./docs/rate-limits.md) — текущие лимиты и рекомендации для фронта.
- [Radio-engine HTTP contract](./docs/engine-contract.md) — payload, который control-plane отправляет в engine.
- [Radio-engine events](./docs/radio-engine-events.md) — Redis Stream events и правила now-playing.

Репозиторий: https://github.com/MTUCI-Project/control-plane (`main`).

## Конфигурация

- `DATABASE_URL` — PostgreSQL для пользователей, RBAC, станций, плейлистов и событий.
- `CORS_ORIGIN` — origin фронта, который будет ходить в backend с cookie-auth.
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
- `user`: базовая роль для всех новых регистраций; действия только со своими ресурсами: станции, runtime, плейлисты, библиотека треков, очередь, расписания, playback, объявления.

Ключевые permissions:

- Users: `users.read`, `users.read_deleted`, `users.ban`, `users.manage`
- Roles: `roles.read`, `roles.manage`, `roles.assign`, `permissions.read`
- Stations/runtime: `stations.read`, `stations.create`, `stations.update`, `stations.delete`, `stations.playback`, `stations.read_all`, `stations.manage_all`, `runtime.read`
- Playlists/library/queue: `playlists.read`, `playlists.manage`, `playlists.read_all`, `playlists.manage_all`, `library.read`, `library.manage`, `queue.read`, `queue.manage`
- Radio ops: `schedules.manage`, `announcements.manage`, `announcements.manage_all`
- Engine events: `engine_events.read`, `engine_events.read_all`

Полная таблица ролей и назначение каждого permission описаны в [docs/rbac.md](./docs/rbac.md). Permission для каждого HTTP/WS endpoint указаны в [docs/api.md](./docs/api.md).


## TSOA и Swagger

HTTP API описывается через tsoa-контроллеры в `src/http/controllers`. Express-router файлы больше не монтируются в `createApp`: middleware rate-limit/cors/cookies остается в Express, а endpoint-роутинг делает только `RegisterRoutes`.

Для обновления OpenAPI и generated routes:

```bash
npm run tsoa:gen
```

## Production Docker

Backend собирается multi-stage Dockerfile в отдельный контейнер. Compose включает Postgres, Redis и MinIO, которые поднимаются вместе с app-контейнером.

2. Соберать и запустить:
   ```bash
   docker compose -f docker-compose.prod.yml up -d
   ```

3. Применить миграции Prisma (один раз после первого запуска):
   ```bash
   docker compose -f docker-compose.prod.yml exec app npx prisma migrate deploy
   ```

4. (Опционально) Засей тестовых пользователей:
   ```bash
   docker compose -f docker-compose.prod.yml exec app npx prisma db seed
   ```

### Архитектура деплоя

- Backend (`:3000`) — контейнер в compose, общается с Postgres, Redis и MinIO внутри сети.
- Frontend — отдельно; может быть static Vite build на Nginx или React контейнер. Ходит в backend по `CORS_ORIGIN`.
- (Опционально) Reverse proxy (Nginx/Traefik) — перед backend/frontend, если нужен один домен.

Пример Nginx:
```nginx
upstream backend { server control-plane:3000; }
upstream frontend { server frontend-web:3000; }
server {
    listen 80;
    server_name example.com;
    location / { proxy_pass http://frontend; }
    location /api { proxy_pass http://backend; }
}
```

Swagger содержит теги `Auth`, `Users`, `Radio`, `Admin`, `Health`, security-схемы для cookie auth и описания основных frontend/runtime endpoints. В OpenAPI `servers` оставлен same-origin `/`, поэтому Swagger UI больше не склеивает URL вида `https://http://...` и отправляет запросы на тот же host, где открыты `/docs`.

## Runtime / now playing

Текущий трек ищется по свежим событиям radio-engine в Redis Stream `ENGINE_EVENTS_STREAM` через reverse scan. Поиск пропускает служебные события очереди, но сохраняет queue hints; терминальные события вроде `track.finished`/`station.stopped` корректно возвращают отсутствие текущего трека. Если в Redis нет подходящего свежего события, API возвращает fallback из `Station.runtimeSnapshot`, который заполняется consumer-ом событий.

Полезные frontend endpoints:

- `GET /public/stations/:slug/runtime` — публичный runtime станции: stream URL, состояние, текущий/предыдущий трек, очередь, источник данных.
- `GET /public/stations/:slug/current-track` — только текущий трек для публичного плеера.
- `GET /stations/:id/runtime` — runtime своей станции.
- `GET /stations/:id/current-track` — текущий трек своей станции.
- `GET /stations/:id/dashboard` — агрегат для кабинета: станция, runtime, активный плейлист, расписание и счетчики.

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
- `GET /public/stations/:slug/runtime`
- `GET /public/stations/:slug/current-track`
- `GET /stations`
- `POST /stations`
- `GET /stations/:id`
- `GET /stations/:id/dashboard`
- `GET /stations/:id/runtime`
- `GET /stations/:id/current-track`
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

Важно по совместимости: `radio-engine` строго валидирует queue JSON. В `tracks[]` нельзя отправлять неизвестные top-level поля. `durationMs` не отправляется рядом с `itemId/media/title/artist`; для runtime API длительность берется из БД и, если нужно для событий, хранится в `metadata.durationMs` строкой.

## Library / Queue API для фронта

Треки вынесены в отдельное API библиотеки. В текущей модели БД трек — это `PlaylistItem`, поэтому библиотека возвращает все загруженные пользователем элементы плейлистов вместе с контекстом станции и плейлиста.

Library (`library.read` для чтения, `library.manage` для изменения):

- `GET /library/tracks?stationId=&playlistId=&q=&limit=&offset=` — все доступные пользователю загруженные треки.
- `GET /library/tracks/:id` — один трек с контекстом станции/плейлиста.
- `PATCH /library/tracks/:id` — изменить `title`, `artist`, `metadata`.
- `DELETE /library/tracks/:id` — удалить трек из плейлиста и перепаковать позиции.

Queue текущей станции — это активный плейлист станции (`queue.read` для чтения, `queue.manage` для изменения):

- `GET /stations/:stationId/queue` — текущий редактируемый порядок active playlist.
- `PATCH /stations/:stationId/queue/reorder` — полный reorder, body: `{ "itemIds": ["..."] }`.
- `POST /stations/:stationId/queue/next` — добавить библиотечный трек следующим, body: `{ "trackId": "..." }`. Если трек уже в active playlist, он перемещается; если из другого плейлиста — создается новый queue item с тем же media object.
- `DELETE /stations/:stationId/queue/items/:itemId` — удалить item из активной очереди.
- `POST /stations/:stationId/queue/shuffle` — перемешать active playlist, включить `playbackMode=shuffle`, вернуть свежий random `seed` и новый порядок `itemIds`.

Shuffle в runtime больше не использует `array.sort(() => Math.random() - 0.5)`. Очередь строится через Fisher–Yates на `crypto.randomInt`, а `shuffleCursor` хранит свежий random `seed`, порядок и `nextIndex`, чтобы refill не повторял один и тот же трек без необходимости.

## WebSocket runtime

Для фронта добавлен WebSocket без отдельной внешней зависимости:

- `ws://localhost:3000/ws/stations/:id/runtime` — приватный runtime своей станции. Auth: cookie `accessToken` или query `?token=...`; нужен `runtime.read`.
- `ws://localhost:3000/ws/public/stations/:slug/runtime` — публичный runtime публичной станции.

Сервер отправляет:

```json
{ "type": "hello", "stationId": "...", "public": false }
```

Затем примерно раз в секунду:

```json
{ "type": "runtime", "stationId": "...", "data": { "currentTrack": { "elapsedMs": 12345, "progress": 0.42 } } }
```

Если radio-engine прислал frontend-visible ошибку вроде `media.failure`, дополнительно отправляется:

```json
{ "type": "station.error", "stationId": "...", "error": { "code": "DECODE_FAILED", "message": "Track could not be decoded" } }
```
