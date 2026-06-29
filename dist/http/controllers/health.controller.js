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
Object.defineProperty(exports, "__esModule", { value: true });
exports.HealthController = void 0;
const tsoa_1 = require("tsoa");
const health_service_1 = require("../../domain/health/health.service");
let HealthController = class HealthController extends tsoa_1.Controller {
    /**
     * GET /health
     * public health info
     */
    getHealth() {
        return (0, health_service_1.getHealth)();
    }
    /**
     * GET /db/ping
     * checks DB connectivity
     */
    async dbPing() {
        await (0, health_service_1.pingDb)();
        return { status: 'ok' };
    }
    /**
     * GET /storage/ping
     * checks MinIO bucket availability
     */
    async storagePing() {
        const { bucket, exists } = await (0, health_service_1.pingStorage)();
        return { status: 'ok', bucket, exists };
    }
    /**
     * GET /redis/ping
     * checks Redis connectivity
     */
    async redisPing() {
        await (0, health_service_1.pingRedis)();
        return { status: 'ok' };
    }
};
exports.HealthController = HealthController;
__decorate([
    (0, tsoa_1.Get)('health'),
    (0, tsoa_1.SuccessResponse)(200, 'Ok'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Object)
], HealthController.prototype, "getHealth", null);
__decorate([
    (0, tsoa_1.Get)('db/ping'),
    (0, tsoa_1.SuccessResponse)(200, 'Ok'),
    (0, tsoa_1.Response)(500, 'Internal error'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], HealthController.prototype, "dbPing", null);
__decorate([
    (0, tsoa_1.Get)('storage/ping'),
    (0, tsoa_1.SuccessResponse)(200, 'Ok'),
    (0, tsoa_1.Response)(500, 'Internal error'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], HealthController.prototype, "storagePing", null);
__decorate([
    (0, tsoa_1.Get)('redis/ping'),
    (0, tsoa_1.SuccessResponse)(200, 'Ok'),
    (0, tsoa_1.Response)(500, 'Internal error'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], HealthController.prototype, "redisPing", null);
exports.HealthController = HealthController = __decorate([
    (0, tsoa_1.Route)(''),
    (0, tsoa_1.Tags)('Health')
], HealthController);
