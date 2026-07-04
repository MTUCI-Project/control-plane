# Rate limits

Rate limits реализованы через `rate-limiter-flexible` и Redis. В test environment лимиты отключены.

## Current limits

| Scope | Middleware | Key | Limit |
| --- | --- | --- | --- |
| General API | `generalRateLimit` | user id, fallback IP | 120 requests / 60 seconds |
| Auth routes | `authRateLimit` | IP | 120 requests / 60 seconds |
| Login by IP | `loginRateLimit` | IP | 20 attempts / 60 seconds |
| Login by email | `loginRateLimit` | normalized email | 10 attempts / 60 seconds |

`generalRateLimit` пропускает `/auth/*`, потому auth routes имеют отдельные лимиты.

## Error response

При превышении лимита API возвращает HTTP `429`:

```json
{
  "error": {
    "code": "TOO_MANY_REQUESTS",
    "message": "Rate limit exceeded",
    "requestId": "..."
  }
}
```

Для login может прийти message `Too many login attempts`.

## Frontend recommendations

- На `429` показывать короткое сообщение и не ретраить немедленно.
- Для login блокировать кнопку на несколько секунд после `429`.
- Для realtime использовать WebSocket runtime вместо polling `/runtime` каждую секунду.
- Для поиска библиотеки использовать debounce 300–500 ms и пагинацию.

## Operational notes

Redis key prefixes:

- `rl:api`
- `rl:auth`
- `rl:login:ip`
- `rl:login:user`

Если API стоит за reverse proxy, нужно включить `app.set('trust proxy', 1)`, иначе IP-лимиты будут видеть адрес proxy.
