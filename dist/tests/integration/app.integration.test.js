"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const supertest_1 = __importDefault(require("supertest"));
const app_1 = require("../../app");
(0, vitest_1.describe)('app (integration)', () => {
    const app = (0, app_1.createApp)();
    (0, vitest_1.it)('GET unknown route -> 404 NOT_FOUND envelope + x-request-id', async () => {
        const res = await (0, supertest_1.default)(app).get('/__nope__').expect(404);
        (0, vitest_1.expect)(res.headers['x-request-id']).toBeTruthy();
        (0, vitest_1.expect)(res.body).toEqual({
            error: {
                code: 'NOT_FOUND',
                message: 'Route not found',
                path: '/__nope__',
                requestId: res.headers['x-request-id'],
            },
        });
    });
    (0, vitest_1.it)('echoes incoming x-request-id', async () => {
        const res = await (0, supertest_1.default)(app)
            .get('/__nope__')
            .set('x-request-id', 'abc')
            .expect(404);
        (0, vitest_1.expect)(res.headers['x-request-id']).toBe('abc');
        (0, vitest_1.expect)(res.body.error.requestId).toBe('abc');
    });
    (0, vitest_1.it)('POST /auth/refresh without cookie -> 401 UNAUTHORIZED Missing refresh token', async () => {
        const res = await (0, supertest_1.default)(app).post('/auth/refresh').expect(401);
        (0, vitest_1.expect)(res.body.error.code).toBe('UNAUTHORIZED');
        (0, vitest_1.expect)(res.body.error.message).toBe('Missing refresh token');
        (0, vitest_1.expect)(res.body.error.requestId).toBeTruthy();
    });
    (0, vitest_1.it)('GET /users/me without accessToken -> 401 UNAUTHORIZED Missing access token', async () => {
        const res = await (0, supertest_1.default)(app).get('/users/me').expect(401);
        (0, vitest_1.expect)(res.body.error.code).toBe('UNAUTHORIZED');
        (0, vitest_1.expect)(res.body.error.message).toBe('Missing access token');
        (0, vitest_1.expect)(res.body.error.requestId).toBeTruthy();
    });
    (0, vitest_1.it)('malformed JSON body -> 400 INVALID_JSON', async () => {
        const res = await (0, supertest_1.default)(app)
            .post('/auth/login')
            .set('content-type', 'application/json')
            .send('}{')
            .expect(400);
        (0, vitest_1.expect)(res.body).toEqual({
            error: {
                code: 'INVALID_JSON',
                message: 'Malformed JSON body',
                requestId: res.headers['x-request-id'],
            },
        });
    });
});
