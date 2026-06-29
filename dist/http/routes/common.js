"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.upload = void 0;
exports.asyncRoute = asyncRoute;
exports.requireAuth = requireAuth;
exports.requirePermissions = requirePermissions;
const multer_1 = __importDefault(require("multer"));
const env_1 = require("../../config/env");
const authentication_1 = require("../tsoa/authentication");
const guards_1 = require("../tsoa/guards");
const ApiError_1 = require("../errors/ApiError");
function asyncRoute(handler) {
    return (req, res, next) => {
        void handler(req, res, next).catch(next);
    };
}
function requireAuth() {
    return (req, _res, next) => {
        void (async () => {
            const principal = await (0, authentication_1.expressAuthentication)(req, 'cookieAuth');
            if (!principal?.id) {
                throw (0, ApiError_1.apiError)(401, 'UNAUTHORIZED', 'Missing auth');
            }
            req.user = principal;
            next();
        })().catch(next);
    };
}
function requirePermissions(required) {
    return (req, _res, next) => {
        void (async () => {
            if (!req.user?.id) {
                const principal = await (0, authentication_1.expressAuthentication)(req, 'cookieAuth');
                if (!principal?.id) {
                    throw (0, ApiError_1.apiError)(401, 'UNAUTHORIZED', 'Missing auth');
                }
                req.user = principal;
            }
            await (0, guards_1.requirePermissions)(req.user, required);
            next();
        })().catch(next);
    };
}
exports.upload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: env_1.env.MAX_UPLOAD_BYTES },
});
