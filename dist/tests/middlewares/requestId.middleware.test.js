"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const http_1 = require("../testUtils/http");
const requestId_middleware_1 = require("../../http/middlewares/requestId.middleware");
(0, vitest_1.describe)('requestIdMiddleware', () => {
    (0, vitest_1.it)('uses incoming x-request-id when length <= 100', () => {
        const req = (0, http_1.makeReq)({ headers: { 'x-request-id': 'abc' } });
        const { res, headers } = (0, http_1.makeRes)();
        const next = vitest_1.vi.fn();
        (0, requestId_middleware_1.requestIdMiddleware)(req, res, next);
        (0, vitest_1.expect)(req.requestId).toBe('abc');
        (0, vitest_1.expect)(headers['x-request-id']).toBe('abc');
        (0, vitest_1.expect)(next).toHaveBeenCalledOnce();
    });
    (0, vitest_1.it)('generates uuid when x-request-id is missing', () => {
        const req = (0, http_1.makeReq)({ headers: {} });
        const { res, headers } = (0, http_1.makeRes)();
        const next = vitest_1.vi.fn();
        (0, requestId_middleware_1.requestIdMiddleware)(req, res, next);
        (0, vitest_1.expect)(typeof req.requestId).toBe('string');
        (0, vitest_1.expect)(req.requestId.length).toBeGreaterThan(10);
        (0, vitest_1.expect)(headers['x-request-id']).toBe(req.requestId);
        (0, vitest_1.expect)(next).toHaveBeenCalledOnce();
    });
    (0, vitest_1.it)('ignores too long x-request-id (>100)', () => {
        const long = 'a'.repeat(101);
        const req = (0, http_1.makeReq)({ headers: { 'x-request-id': long } });
        const { res, headers } = (0, http_1.makeRes)();
        const next = vitest_1.vi.fn();
        (0, requestId_middleware_1.requestIdMiddleware)(req, res, next);
        (0, vitest_1.expect)(req.requestId).not.toBe(long);
        (0, vitest_1.expect)(headers['x-request-id']).toBe(req.requestId);
        (0, vitest_1.expect)(next).toHaveBeenCalledOnce();
    });
});
