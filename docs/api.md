# API overview

Base URL в dev: `http://localhost:3000`. Swagger UI: `/docs`. В OpenAPI используется same-origin server `/`, поэтому Swagger отправляет запросы на host, где открыт UI.

Auth использует httpOnly cookies `accessToken` и `refreshToken`. В development также разрешен `Authorization: Bearer <token>` для Swagger/curl. Ответы ошибок приходят в формате `ErrorEnvelopeDTO`.

Колонка **Permission/Auth** показывает минимальные требования RBAC. Если в ячейке несколько permissions через `+`, нужны все перечисленные permissions. Public endpoints не требуют auth.

## Auth

| Method | Path | Permission/Auth | Назначение |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | public | Создать пользователя, выдать роль `user`, выставить cookies и вернуть пользователя с `roles`/`permissions`. |
| `POST` | `/auth/login` | public | Войти, выставить cookies, вернуть пользователя с `roles`/`permissions`. |
| `POST` | `/auth/refresh` | refresh cookie/body token | Обновить access token. |
| `POST` | `/auth/logout` | authenticated | Отозвать текущий access token, опционально refresh token, и очистить cookies. |

`POST /auth/login` и `POST /auth/register` возвращают тот же RBAC view, что и `/users/me`:

```json
{
  "user": {
    "id": "...",
    "email": "admin@example.local",
    "displayName": "Admin",
    "isBanned": false,
    "roles": ["admin"],
    "permissions": ["stations.read", "runtime.read", "stations.playback"]
  }
}
```

## Users

| Method | Path | Permission/Auth | Назначение |
| --- | --- | --- | --- |
| `GET` | `/users/me` | authenticated | Текущий пользователь с ролями и permissions. |
| `GET` | `/users/:id` | optional auth | Public profile. Если профиль soft-deleted, увидеть его может только principal с `users.read_deleted`. |

## Public station/player

| Method | Path | Permission/Auth | Назначение |
| --- | --- | --- | --- |
| `GET` | `/public/stations/:slug` | public | Данные публичной станции. |
| `GET` | `/public/stations/:slug/runtime` | public | Runtime: состояние, stream URL, трек, queue hints. |
| `GET` | `/public/stations/:slug/current-track` | public | Только текущий трек. |
| `WS` | `/ws/public/stations/:slug/runtime` | public | Realtime runtime публичной станции. |

## Stations and runtime

| Method | Path | Permission/Auth | Назначение |
| --- | --- | --- | --- |
| `GET` | `/stations` | `stations.read` | Список своих станций. |
| `POST` | `/stations` | `stations.create` | Создать станцию. |
| `GET` | `/stations/:id` | `stations.read` | Прочитать свою станцию. |
| `PATCH` | `/stations/:id` | `stations.update` | Обновить станцию. |
| `DELETE` | `/stations/:id` | `stations.delete` | Soft-delete станции. |
| `GET` | `/stations/:id/dashboard` | `stations.read` + `runtime.read` | Агрегат для фронта кабинета: station, runtime, active playlist, daily schedule, counters. |
| `GET` | `/stations/:id/runtime` | `stations.read` + `runtime.read` | Runtime своей станции. |
| `GET` | `/stations/:id/current-track` | `stations.read` + `runtime.read` | Текущий трек своей станции. |
| `POST` | `/stations/:id/start` | `stations.playback` | Поднять станцию в `radio-engine` и запустить эфир. |
| `POST` | `/stations/:id/stop` | `stations.playback` | Остановить эфир. |
| `POST` | `/stations/:id/skip` | `stations.playback` | Пропустить текущий трек. |
| `POST` | `/stations/:id/active-playlist` | `stations.update` + `playlists.read` | Выбрать active playlist, опционально immediate switch. |
| `WS` | `/ws/stations/:id/runtime` | `runtime.read` + owner station | Realtime runtime своей станции. |

## Playlists and schedule

| Method | Path | Permission/Auth | Назначение |
| --- | --- | --- | --- |
| `GET` | `/stations/:id/playlists` | `playlists.read` | Плейлисты своей станции. |
| `POST` | `/stations/:id/playlists` | `playlists.manage` | Создать плейлист. |
| `PATCH` | `/playlists/:id` | `playlists.manage` | Обновить плейлист. |
| `DELETE` | `/playlists/:id` | `playlists.manage` | Soft-delete плейлиста. |
| `POST` | `/playlists/:id/items/upload` | `playlists.manage` | Загрузить аудио в MinIO и создать item. |
| `PATCH` | `/playlists/:id/items/reorder` | `playlists.manage` | Полный reorder item-ов плейлиста. |
| `GET` | `/stations/:id/schedule/daily` | `stations.read` | Прочитать дневное расписание. |
| `PUT` | `/stations/:id/schedule/daily` | `schedules.manage` | Полностью заменить дневное расписание. |

## Library API

Library — пользовательский каталог загруженных аудио. В текущей БД трек представлен `PlaylistItem`, поэтому ответ содержит контекст станции и плейлиста.

| Method | Path | Permission/Auth | Назначение |
| --- | --- | --- | --- |
| `GET` | `/library/tracks?stationId=&playlistId=&q=&limit=&offset=` | `library.read` | Найти загруженные треки пользователя. |
| `GET` | `/library/tracks/:id` | `library.read` | Прочитать один трек. |
| `PATCH` | `/library/tracks/:id` | `library.manage` | Обновить `title`, `artist`, `metadata`. |
| `DELETE` | `/library/tracks/:id` | `library.manage` | Удалить item, перепаковать позиции и refill queue при необходимости. |

## Queue API

Queue API управляет редактируемой очередью станции. Источник очереди — active playlist.

| Method | Path | Permission/Auth | Назначение |
| --- | --- | --- | --- |
| `GET` | `/stations/:stationId/queue` | `queue.read` | Текущий порядок active playlist. |
| `PATCH` | `/stations/:stationId/queue/reorder` | `queue.manage` | Полный reorder active playlist. |
| `POST` | `/stations/:stationId/queue/next` | `queue.manage` | Добавить библиотечный трек следующим. |
| `DELETE` | `/stations/:stationId/queue/items/:itemId` | `queue.manage` | Удалить item из active playlist. |
| `POST` | `/stations/:stationId/queue/shuffle` | `queue.manage` | Перемешать active playlist, включить shuffle и вернуть seed/order. |

`queue/next` принимает `{ "trackId": "..." }`. Если item уже в active playlist — он перемещается сразу после текущей позиции. Если item из другого плейлиста пользователя — создается новый item с тем же media object.

## Announcements

| Method | Path | Permission/Auth | Назначение |
| --- | --- | --- | --- |
| `POST` | `/stations/:id/announcements/audio` | `announcements.manage` | Загрузить готовое аудио объявления. |
| `POST` | `/stations/:id/announcements/tts` | `announcements.manage` | Поставить TTS job. |
| `GET` | `/announcements/:id` | `announcements.manage` | Статус объявления. |

## Admin API

| Method | Path | Permission/Auth | Назначение |
| --- | --- | --- | --- |
| `GET` | `/admin/users` | `users.read` | Список пользователей. |
| `GET` | `/admin/users/:id` | `users.read` | Детали пользователя и assigned roles. |
| `POST` | `/admin/users/:id/ban` | `users.ban` | Забанить пользователя. |
| `POST` | `/admin/users/:id/unban` | `users.ban` | Разбанить пользователя. |
| `DELETE` | `/admin/users/:id` | `users.manage` | Soft-delete пользователя. |
| `POST` | `/admin/users/:id/restore` | `users.manage` | Restore пользователя. |
| `GET` | `/admin/roles` | `roles.read` | Список ролей с permissions. |
| `GET` | `/admin/permissions` | `permissions.read` | Каталог permissions. |
| `POST` | `/admin/users/:id/roles` | `roles.assign` | Назначить роль пользователю. |
| `DELETE` | `/admin/users/:id/roles/:roleId` | `roles.assign` | Снять роль с пользователя. |
| `GET` | `/admin/stations` | `stations.read_all` | Список станций всех пользователей. |
| `GET` | `/admin/stations/:id` | `stations.read_all` | Детали станции любого пользователя. |
| `PATCH` | `/admin/stations/:id` | `stations.manage_all` | Обновить любую станцию. |
| `DELETE` | `/admin/stations/:id` | `stations.manage_all` | Soft-delete любой станции. |
| `POST` | `/admin/stations/:id/start` | `stations.manage_all` | Start любой станции. |
| `POST` | `/admin/stations/:id/stop` | `stations.manage_all` | Stop любой станции. |
| `POST` | `/admin/stations/:id/skip` | `stations.manage_all` | Skip любой станции. |
| `GET` | `/admin/engine-events` | `engine_events.read_all` | Persisted radio-engine events из Redis consumer-а. |
