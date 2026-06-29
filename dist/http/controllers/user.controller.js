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
exports.UsersController = void 0;
const tsoa_1 = require("tsoa");
const ApiError_1 = require("../errors/ApiError");
const user_schemas_1 = require("../schemas/user.schemas");
const user_service_1 = require("../../domain/users/user.service");
const user_dto_1 = require("../dto/user.dto");
const permissions_1 = require("../../domain/auth/permissions");
let UsersController = class UsersController extends tsoa_1.Controller {
    /**
     * GET /users/me
     * auth required
     */
    async getMe(req) {
        const user = await (0, user_service_1.getUserSelf)(req.user.id);
        if (!user)
            throw (0, ApiError_1.apiError)(401, 'UNAUTHORIZED', 'User not found');
        const roles = await (0, user_service_1.getUserRoleKeys)(req.user.id);
        return (0, user_dto_1.toUserSelfDTO)({
            ...user,
            roles,
            permissions: req.user?.permissions ?? [],
        });
    }
    /**
     * GET /users/:id
     * public profile, viewer-aware
     */
    async getUserPublic(id, req) {
        const params = user_schemas_1.userIdParamsSchema.parse({ id });
        const user = await (0, user_service_1.getUserPublicById)({
            userId: params.id,
            principal: req.user,
        });
        if (!user)
            throw (0, ApiError_1.apiError)(404, 'NOT_FOUND', 'User not found');
        return (0, user_dto_1.toUserPublicDTO)(user);
    }
};
exports.UsersController = UsersController;
__decorate([
    (0, tsoa_1.Get)('me'),
    (0, tsoa_1.Security)('cookieAuth', [permissions_1.Scope.LOAD_PERMISSIONS]),
    __param(0, (0, tsoa_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "getMe", null);
__decorate([
    (0, tsoa_1.Get)('{id}'),
    (0, tsoa_1.Security)('optionalCookieAuth'),
    __param(0, (0, tsoa_1.Path)()),
    __param(1, (0, tsoa_1.Request)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "getUserPublic", null);
exports.UsersController = UsersController = __decorate([
    (0, tsoa_1.Route)('users'),
    (0, tsoa_1.Tags)('Users')
], UsersController);
