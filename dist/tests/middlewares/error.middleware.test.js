"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const zod_1 = require("zod");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const client_1 = require("@prisma/client");
const tsoa_1 = require("tsoa");
const http_1 = require("../testUtils/http");
const error_middleware_1 = require("../../http/middlewares/error.middleware");
const ApiError_1 = require("../../http/errors/ApiError");
function run(err, reqPatch) {
    const req = (0, http_1.makeReq)({ path: '/x', method: 'POST', ...reqPatch });
    req.requestId = 'rid-x';
    const r = (0, http_1.makeRes)();
    (0, error_middleware_1.errorMiddleware)(err, req, r.res, () => { });
    return r;
}
(0, vitest_1.describe)('errorMiddleware', () => {
    (0, vitest_1.it)('maps tsoa ValidateError -> 400 VALIDATION_ERROR with fields', () => {
        const err = new tsoa_1.ValidateError({
            body: {
                message: 'invalid',
                value: null,
            },
        }, 'Invalid request');
        const r = run(err);
        (0, vitest_1.expect)(r.statusCode).toBe(400);
        (0, vitest_1.expect)(r.jsonBody.error.code).toBe('VALIDATION_ERROR');
        (0, vitest_1.expect)(r.jsonBody.error.details.fields).toBeDefined();
        (0, vitest_1.expect)(r.jsonBody.error.requestId).toBe('rid-x');
    });
    (0, vitest_1.it)('maps ApiError -> its status/code/message/details', () => {
        const err = (0, ApiError_1.apiError)(403, 'FORBIDDEN', 'Nope', { a: 1 });
        const r = run(err);
        (0, vitest_1.expect)(r.statusCode).toBe(403);
        (0, vitest_1.expect)(r.jsonBody).toEqual({
            error: {
                code: 'FORBIDDEN',
                message: 'Nope',
                details: { a: 1 },
                requestId: 'rid-x',
            },
        });
    });
    (0, vitest_1.it)('maps ZodError -> 400 VALIDATION_ERROR with issues', () => {
        const schema = zod_1.z.object({ username: zod_1.z.string().min(3) });
        let err;
        try {
            schema.parse({ username: 'a' });
            throw new Error('should throw');
        }
        catch (e) {
            err = e;
        }
        const r = run(err);
        (0, vitest_1.expect)(r.statusCode).toBe(400);
        (0, vitest_1.expect)(r.jsonBody.error.code).toBe('VALIDATION_ERROR');
        (0, vitest_1.expect)(Array.isArray(r.jsonBody.error.details.issues)).toBe(true);
    });
    (0, vitest_1.it)('maps invalid JSON SyntaxError -> 400 INVALID_JSON', () => {
        const err = new SyntaxError('Unexpected token } in JSON');
        err.type = 'entity.parse.failed';
        const r = run(err);
        (0, vitest_1.expect)(r.statusCode).toBe(400);
        (0, vitest_1.expect)(r.jsonBody).toEqual({
            error: {
                code: 'INVALID_JSON',
                message: 'Malformed JSON body',
                requestId: 'rid-x',
            },
        });
    });
    (0, vitest_1.it)('maps TokenExpiredError -> 401 TOKEN_EXPIRED', () => {
        const err = new jsonwebtoken_1.default.TokenExpiredError('jwt expired', new Date());
        const r = run(err);
        (0, vitest_1.expect)(r.statusCode).toBe(401);
        (0, vitest_1.expect)(r.jsonBody.error.code).toBe('TOKEN_EXPIRED');
    });
    (0, vitest_1.it)('maps NotBeforeError -> 401 TOKEN_NOT_ACTIVE', () => {
        const err = new jsonwebtoken_1.default.NotBeforeError('jwt not active', new Date());
        const r = run(err);
        (0, vitest_1.expect)(r.statusCode).toBe(401);
        (0, vitest_1.expect)(r.jsonBody.error.code).toBe('TOKEN_NOT_ACTIVE');
    });
    (0, vitest_1.it)('maps JsonWebTokenError -> 401 INVALID_TOKEN', () => {
        const err = new jsonwebtoken_1.default.JsonWebTokenError('invalid token');
        const r = run(err);
        (0, vitest_1.expect)(r.statusCode).toBe(401);
        (0, vitest_1.expect)(r.jsonBody.error.code).toBe('INVALID_TOKEN');
    });
    (0, vitest_1.it)('maps Prisma P2002 -> 409 CONFLICT with target', () => {
        const err = new client_1.Prisma.PrismaClientKnownRequestError('Unique constraint', {
            code: 'P2002',
            clientVersion: '5.18.0',
            meta: { target: ['User_username_key'] },
        });
        const r = run(err);
        (0, vitest_1.expect)(r.statusCode).toBe(409);
        (0, vitest_1.expect)(r.jsonBody.error.code).toBe('CONFLICT');
        (0, vitest_1.expect)(r.jsonBody.error.details.target).toEqual(['User_username_key']);
    });
    (0, vitest_1.it)('maps Prisma P2025 -> 404 NOT_FOUND', () => {
        const err = new client_1.Prisma.PrismaClientKnownRequestError('Record not found', { code: 'P2025', clientVersion: '5.18.0' });
        const r = run(err);
        (0, vitest_1.expect)(r.statusCode).toBe(404);
        (0, vitest_1.expect)(r.jsonBody.error.code).toBe('NOT_FOUND');
    });
    (0, vitest_1.it)('maps Prisma P2003 -> 409 CONFLICT with field_name', () => {
        const err = new client_1.Prisma.PrismaClientKnownRequestError('FK constraint', {
            code: 'P2003',
            clientVersion: '5.18.0',
            meta: { field_name: 'userId' },
        });
        const r = run(err);
        (0, vitest_1.expect)(r.statusCode).toBe(409);
        (0, vitest_1.expect)(r.jsonBody.error.code).toBe('CONFLICT');
        (0, vitest_1.expect)(r.jsonBody.error.details.field_name).toBe('userId');
    });
    (0, vitest_1.it)('maps other Prisma known errors -> 400 DB_ERROR', () => {
        const err = new client_1.Prisma.PrismaClientKnownRequestError('Other prisma err', { code: 'P9999', clientVersion: '5.18.0' });
        const r = run(err);
        (0, vitest_1.expect)(r.statusCode).toBe(400);
        (0, vitest_1.expect)(r.jsonBody.error.code).toBe('DB_ERROR');
        (0, vitest_1.expect)(r.jsonBody.error.details.prismaCode).toBe('P9999');
    });
    (0, vitest_1.it)('fallback -> 500 INTERNAL_SERVER_ERROR', () => {
        const r = run(new Error('boom'));
        (0, vitest_1.expect)(r.statusCode).toBe(500);
        (0, vitest_1.expect)(r.jsonBody.error.code).toBe('INTERNAL_SERVER_ERROR');
        (0, vitest_1.expect)(r.jsonBody.error.requestId).toBe('rid-x');
    });
});
