# RBAC

RBAC состоит из `Role`, `Permission`, `RolePermission` и `RoleAssignment`. Permission keys используются в трех местах:

- `@Security('cookieAuth', [...])` в tsoa-контроллерах;
- ручные guard-проверки, например private WebSocket runtime;
- `prisma/seed.ts` и registration flow.

`POST /auth/register` теперь сам гарантирует, что системная роль `user`, её permissions и assignment существуют. Поэтому новые пользователи получают базовые права даже если seed ещё не запускался или был запущен на старой БД.

## System roles

| Role | Назначение | Permissions |
| --- | --- | --- |
| `admin` | Полный системный доступ. | Все permissions из enum `Permission`. |
| `moderator` | Модерация и read-only/admin обзор без полного mutation-доступа. | `users.read`, `users.read_deleted`, `users.ban`, `roles.read`, `permissions.read`, `stations.read_all`, `playlists.read_all`, `engine_events.read_all`. |
| `user` | Базовая роль для всех новых регистраций. Может работать только со своими ресурсами. | `users.read`, `stations.read`, `stations.create`, `stations.update`, `stations.delete`, `stations.playback`, `runtime.read`, `playlists.read`, `playlists.manage`, `library.read`, `library.manage`, `queue.read`, `queue.manage`, `schedules.manage`, `announcements.manage`, `engine_events.read`. |

## Permission catalog

### Users

| Permission | Что разрешает |
| --- | --- |
| `users.read` | Читать профили пользователей в user/admin views. |
| `users.read_deleted` | Читать soft-deleted пользователей, которые иначе скрыты. |
| `users.ban` | Банить и разбанивать пользователей. |
| `users.manage` | Soft-delete и restore пользователей. |

### Roles and permissions

| Permission | Что разрешает |
| --- | --- |
| `roles.read` | Читать роли и назначенные им permissions. |
| `roles.manage` | Создавать/изменять/удалять роли и их permissions. Сейчас зарезервировано под будущий role-management API. |
| `roles.assign` | Назначать и снимать роли пользователям. |
| `permissions.read` | Читать каталог permissions. |

### Stations and runtime

| Permission | Что разрешает |
| --- | --- |
| `stations.read` | Читать свои станции и station metadata. |
| `stations.create` | Создавать свои станции. |
| `stations.update` | Обновлять свои станции и выбирать active playlist. |
| `stations.delete` | Soft-delete своих станций. |
| `stations.playback` | Start/stop/skip playback своих станций. |
| `stations.read_all` | Читать станции всех пользователей через admin API. |
| `stations.manage_all` | Изменять/delete/start/stop/skip станции всех пользователей через admin API. |
| `runtime.read` | Читать private runtime/current-track/dashboard своих станций и подключаться к private runtime WebSocket. Public runtime endpoints остаются публичными. |

### Playlists, library and queue

| Permission | Что разрешает |
| --- | --- |
| `playlists.read` | Читать плейлисты и playlist items своих станций. |
| `playlists.manage` | Создавать/изменять/удалять плейлисты, загружать audio items и делать reorder items. |
| `playlists.read_all` | Читать плейлисты всех пользователей в admin/moderation сценариях. |
| `playlists.manage_all` | Управлять плейлистами всех пользователей. Сейчас зарезервировано под будущий admin API. |
| `library.read` | Читать библиотеку загруженных треков пользователя (`PlaylistItem` с контекстом станции/плейлиста). |
| `library.manage` | Изменять metadata и удалять треки из пользовательской библиотеки. |
| `queue.read` | Читать редактируемую очередь active playlist своей станции. |
| `queue.manage` | Reorder, remove, add-next и shuffle active playlist queue своей станции. |

### Radio operations

| Permission | Что разрешает |
| --- | --- |
| `schedules.manage` | Читать и полностью заменять daily schedule своих станций. |
| `announcements.manage` | Создавать audio/TTS announcements и читать их статус для своих станций. |
| `announcements.manage_all` | Управлять announcements всех пользователей. Сейчас зарезервировано под будущий admin API. |

### Engine events

| Permission | Что разрешает |
| --- | --- |
| `engine_events.read` | Читать события radio-engine по своим станциям. Сейчас используется как базовое право роли `user`; отдельный owner endpoint может быть добавлен позже. |
| `engine_events.read_all` | Читать persisted radio-engine events всех станций через `/admin/engine-events`. |

## Ownership rules

Permissions дают право на тип операции, но не отменяют ownership checks:

- station owner проверяется перед owner routes;
- playlist должен принадлежать станции пользователя;
- library track — это `PlaylistItem`, доступный только через станции пользователя;
- queue API работает только с active playlist своей станции;
- private WebSocket требует `runtime.read`, валидный token и owner-доступ к станции;
- `/admin/*` endpoints используют отдельные `*_all`/admin permissions.

## Auth response contract

`POST /auth/login`, `POST /auth/register` и `GET /users/me` возвращают согласованный RBAC view:

```json
{
  "id": "...",
  "email": "admin@example.local",
  "displayName": "Admin",
  "isBanned": false,
  "roles": ["admin"],
  "permissions": ["stations.read", "runtime.read", "queue.manage"]
}
```

Если `roles` или `permissions` пустые у seeded admin/user, это регрессия seed/register/login/me mapping.
