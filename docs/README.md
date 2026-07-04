# Control Plane docs

- [API overview](./api.md) — основные HTTP endpoints для фронта, админки и публичного плеера.
- [HTTP contracts](./contracts.md) — ключевые DTO, примеры request/response и совместимость с `radio-engine`.
- [WebSocket runtime](./websocket.md) — realtime contract для текущего трека, прогресса и frontend-visible ошибок.
- [RBAC](./rbac.md) — роли, permissions и правила доступа к ресурсам.
- [Rate limits](./rate-limits.md) — текущие лимиты Express middleware и рекомендации для клиента.
- [Radio-engine HTTP contract](./engine-contract.md) — что control-plane отправляет в engine.
- [Radio-engine events](./radio-engine-events.md) — Redis Streams, payload events и правила now-playing.

Swagger в dev доступен на `/docs`; OpenAPI генерируется из tsoa-контроллеров командой `npm run tsoa:gen`.
