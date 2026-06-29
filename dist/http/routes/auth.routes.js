"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAuthRouter = createAuthRouter;
const express_1 = require("express");
const env_1 = require("../../config/env");
const auth_schemas_1 = require("../schemas/auth.schemas");
const auth_service_1 = require("../../domain/auth/auth.service");
const token_service_1 = require("../../domain/auth/token.service");
const tokenBlacklist_service_1 = require("../../domain/auth/tokenBlacklist.service");
const auth_dto_1 = require("../dto/auth.dto");
const ApiError_1 = require("../errors/ApiError");
const common_1 = require("./common");
function wantsTokensInBody(req) {
    const header = String(req.headers['x-client-type'] ?? '').toLowerCase();
    return header === 'mobile' || header === 'bearer' || req.query.tokens === 'body';
}
function setAuthCookies(res, accessToken, refreshToken) {
    const isProd = env_1.env.NODE_ENV === 'production';
    res.cookie('accessToken', accessToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: 'lax',
        path: '/',
        maxAge: env_1.env.JWT_EXPIRES_IN * 1000,
    });
    res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: 'lax',
        path: '/',
        maxAge: env_1.env.JWT_REFRESH_EXPIRES_IN * 1000,
    });
}
function clearAuthCookies(res) {
    res.cookie('accessToken', '', { path: '/', maxAge: 0 });
    res.cookie('refreshToken', '', { path: '/', maxAge: 0 });
}
function authResponse(req, res, result, status = 200) {
    setAuthCookies(res, result.token, result.refreshToken);
    return res.status(status).json((0, auth_dto_1.toAuthResponseDTO)({
        user: result.user,
        ...(wantsTokensInBody(req)
            ? {
                accessToken: result.token,
                refreshToken: result.refreshToken,
            }
            : {}),
    }));
}
function createAuthRouter() {
    const router = (0, express_1.Router)();
    router.post('/auth/register', (0, common_1.asyncRoute)(async (req, res) => {
        const data = auth_schemas_1.registerSchema.parse(req.body);
        const result = await (0, auth_service_1.registerUser)(data);
        authResponse(req, res, result, 201);
    }));
    router.post('/auth/login', (0, common_1.asyncRoute)(async (req, res) => {
        const data = auth_schemas_1.loginSchema.parse(req.body);
        const result = await (0, auth_service_1.loginUser)(data);
        authResponse(req, res, result);
    }));
    router.post('/auth/refresh', (0, common_1.asyncRoute)(async (req, res) => {
        const refreshToken = req.cookies?.refreshToken ??
            (typeof req.body?.refreshToken === 'string'
                ? req.body.refreshToken
                : undefined);
        if (!refreshToken) {
            throw (0, ApiError_1.apiError)(401, 'UNAUTHORIZED', 'Missing refresh token');
        }
        const payload = await (0, token_service_1.verifyRefreshToken)(refreshToken);
        await (0, tokenBlacklist_service_1.revokeToken)({
            kind: 'refresh',
            jti: payload.jti,
            exp: payload.exp,
        });
        const token = (0, token_service_1.signAccessToken)({ sub: payload.sub });
        const newRefresh = (0, token_service_1.signRefreshToken)({ sub: payload.sub });
        setAuthCookies(res, token, newRefresh);
        res.json({
            status: 'ok',
            ...(wantsTokensInBody(req)
                ? { accessToken: token, refreshToken: newRefresh }
                : {}),
        });
    }));
    router.post('/auth/logout', (0, common_1.asyncRoute)(async (req, res) => {
        const accessToken = req.cookies?.accessToken;
        const refreshToken = req.cookies?.refreshToken ??
            (typeof req.body?.refreshToken === 'string'
                ? req.body.refreshToken
                : undefined);
        if (accessToken) {
            try {
                const p = await (0, token_service_1.verifyAccessToken)(accessToken);
                await (0, tokenBlacklist_service_1.revokeToken)({ kind: 'access', jti: p.jti, exp: p.exp });
            }
            catch { }
        }
        if (refreshToken) {
            try {
                const p = await (0, token_service_1.verifyRefreshToken)(refreshToken);
                await (0, tokenBlacklist_service_1.revokeToken)({
                    kind: 'refresh',
                    jti: p.jti,
                    exp: p.exp,
                });
            }
            catch { }
        }
        clearAuthCookies(res);
        res.json({ status: 'ok' });
    }));
    return router;
}
