"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const http_1 = require("../testUtils/http");
const notFound_middleware_1 = require("../../http/middlewares/notFound.middleware");
(0, vitest_1.describe)('notFoundMiddleware', () => {
    (0, vitest_1.it)('returns 404 envelope with path and requestId (if present)', () => {
        const req = (0, http_1.makeReq)({ path: '/nope' });
        req.requestId = 'rid-1';
        const r = (0, http_1.makeRes)();
        (0, notFound_middleware_1.notFoundMiddleware)(req, r.res, () => { });
        (0, vitest_1.expect)(r.statusCode).toBe(404);
        (0, vitest_1.expect)(r.jsonBody).toEqual({
            error: {
                code: 'NOT_FOUND',
                message: 'Route not found',
                path: '/nope',
                requestId: 'rid-1',
            },
        });
    });
    (0, vitest_1.it)('does not include requestId if missing', () => {
        const req = (0, http_1.makeReq)({ path: '/nope' });
        const r = (0, http_1.makeRes)();
        (0, notFound_middleware_1.notFoundMiddleware)(req, r.res, () => { });
        (0, vitest_1.expect)(r.statusCode).toBe(404);
        (0, vitest_1.expect)(r.jsonBody.error.code).toBe('NOT_FOUND');
        (0, vitest_1.expect)(r.jsonBody.error.path).toBe('/nope');
        (0, vitest_1.expect)('requestId' in r.jsonBody.error).toBe(false);
    });
});
