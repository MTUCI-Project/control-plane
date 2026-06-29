"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthController = void 0;
const tsoa_1 = require("tsoa");
const env_1 = require("../../config/env");
const auth_service_1 = require("../../domain/auth/auth.service");
const token_service_1 = require("../../domain/auth/token.service");
const ApiError_1 = require("../errors/ApiError");
const auth_dto_1 = require("../dto/auth.dto");
const auth_schemas_1 = require("../schemas/auth.schemas");
const tokenBlacklist_service_1 = require("../../domain/auth/tokenBlacklist.service");
let AuthController = class AuthController extends tsoa_1.Controller {
    async register(body, req) {
        const data = auth_schemas_1.registerSchema.parse(body);
        const result = await (0, auth_service_1.registerUser)(data);
        const res = this.mustGetRes(req);
        this.setAuthCookies(res, result.token, result.refreshToken);
        this.setStatus(201);
        return (0, auth_dto_1.toAuthResponseDTO)({ user: result.user });
    }
    async login(body, req) {
        const data = auth_schemas_1.loginSchema.parse(body);
        const result = await (0, auth_service_1.loginUser)(data);
        const res = this.mustGetRes(req);
        this.setAuthCookies(res, result.token, result.refreshToken);
        return (0, auth_dto_1.toAuthResponseDTO)({ user: result.user });
    }
    async refresh(req) {
        const refreshToken = req.cookies?.refreshToken;
        if (!refreshToken)
            throw (0, ApiError_1.apiError)(401, 'UNAUTHORIZED', 'Missing refresh token');
        let payload;
        try {
            payload = await (0, token_service_1.verifyRefreshToken)(refreshToken);
        }
        catch {
            throw (0, ApiError_1.apiError)(401, 'UNAUTHORIZED', 'Invalid refresh token');
        }
        await (0, tokenBlacklist_service_1.revokeToken)({
            kind: 'refresh',
            jti: payload.jti,
            exp: payload.exp,
        });
        const newAccess = (0, token_service_1.signAccessToken)({ sub: payload.sub });
        const newRefresh = (0, token_service_1.signRefreshToken)({ sub: payload.sub });
        const res = this.mustGetRes(req);
        this.setAuthCookies(res, newAccess, newRefresh);
        return { status: 'ok' };
    }
    async logout(req) {
        const accessToken = req.cookies?.accessToken;
        const refreshToken = req.cookies?.refreshToken;
        if (accessToken) {
            try {
                const p = await (0, token_service_1.verifyAccessToken)(accessToken);
                await (0, tokenBlacklist_service_1.revokeToken)({ kind: 'access', jti: p.jti, exp: p.exp });
            }
            catch {
                // ignore this
            }
        }
        if (refreshToken) {
            try {
                const p = await (0, token_service_1.verifyRefreshToken)(refreshToken);
                await (0, tokenBlacklist_service_1.revokeToken)({ kind: 'refresh', jti: p.jti, exp: p.exp });
            }
            catch { }
        }
        const res = this.mustGetRes(req);
        this.clearAuthCookies(res);
        return { status: 'ok' };
    }
    // ---------------- helpers ----------------
    mustGetRes(req) {
        const res = req.res;
        if (!res) {
            throw (0, ApiError_1.apiError)(500, 'INTERNAL', 'Response object is not available');
        }
        return res;
    }
    setAuthCookies(res, accessToken, refreshToken) {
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
    clearAuthCookies(res) {
        res.cookie('accessToken', '', { path: '/', maxAge: 0 });
        res.cookie('refreshToken', '', { path: '/', maxAge: 0 });
    }
};
exports.AuthController = AuthController;
__decorate([
    (0, tsoa_1.Post)('register'),
    (0, tsoa_1.SuccessResponse)(201, 'Created'),
    (0, tsoa_1.Response)(400, 'Validation error', {
        error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request',
            details: {
                issues: [{ path: ['email'], message: 'Invalid email' }],
            },
        },
    }),
    __param(0, (0, tsoa_1.Body)()),
    __param(1, (0, tsoa_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "register", null);
__decorate([
    (0, tsoa_1.Post)('login'),
    (0, tsoa_1.Response)(400, 'Validation error', {
        error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request',
            details: {
                issues: [{ path: ['email'], message: 'Invalid email' }],
            },
        },
    }),
    (0, tsoa_1.Response)(401, 'Invalid credentials', {
        error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password',
        },
    }),
    __param(0, (0, tsoa_1.Body)()),
    __param(1, (0, tsoa_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "login", null);
__decorate([
    (0, tsoa_1.Post)('refresh'),
    __param(0, (0, tsoa_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "refresh", null);
__decorate([
    (0, tsoa_1.Post)('logout'),
    (0, tsoa_1.Security)('cookieAuth'),
    __param(0, (0, tsoa_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "logout", null);
exports.AuthController = AuthController = __decorate([
    (0, tsoa_1.Route)('auth'),
    (0, tsoa_1.Tags)('Auth')
], AuthController);
