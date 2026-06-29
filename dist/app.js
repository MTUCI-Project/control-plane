"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const express_1 = __importDefault(require("express"));
const pino_http_1 = __importDefault(require("pino-http"));
require("reflect-metadata");
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
const logger_1 = require("./config/logger");
const env_1 = require("./config/env");
const requestId_middleware_1 = require("./http/middlewares/requestId.middleware");
const notFound_middleware_1 = require("./http/middlewares/notFound.middleware");
const error_middleware_1 = require("./http/middlewares/error.middleware");
const routes_1 = require("./generated/routes");
const swagger_json_1 = __importDefault(require("./generated/swagger.json"));
const cors_1 = __importDefault(require("cors"));
const rateLimit_middleware_1 = require("./http/middlewares/rateLimit.middleware");
const auth_routes_1 = require("./http/routes/auth.routes");
const radio_routes_1 = require("./http/routes/radio.routes");
const admin_routes_1 = require("./http/routes/admin.routes");
function createApp() {
    const app = (0, express_1.default)();
    // app.set('trust proxy', 1);
    app.use((0, cors_1.default)({
        origin: 'http://localhost:5173',
        credentials: true,
    }));
    app.options('*', (0, cors_1.default)({
        origin: 'http://localhost:5173',
        credentials: true,
    }));
    app.disable('x-powered-by');
    app.use(requestId_middleware_1.requestIdMiddleware);
    app.use((0, pino_http_1.default)({
        logger: logger_1.httpLogger,
        genReqId: (req) => req.requestId,
        customLogLevel: (_req, res, err) => {
            if (err || res.statusCode >= 500)
                return 'error';
            if (res.statusCode >= 400)
                return 'warn';
            return 'info';
        },
        customProps: (req) => ({
            requestId: req.requestId,
            userId: req.user?.id,
            userRole: req.user?.role,
            remoteAddress: req.socket?.remoteAddress,
        }),
        autoLogging: {
            ignore: (req) => req.url === '/health' || req.url === '/healthz',
        },
        serializers: {
            req(req) {
                return {
                    method: req.method,
                    url: req.url,
                    headers: req.headers,
                };
            },
            res(res) {
                return {
                    statusCode: res.statusCode,
                };
            },
        },
    }));
    app.use(express_1.default.json({ limit: '2mb' }));
    app.use(express_1.default.urlencoded({ extended: true }));
    app.use((0, cookie_parser_1.default)());
    if (env_1.env.NODE_ENV !== 'production') {
        app.use('/docs', swagger_ui_express_1.default.serve, swagger_ui_express_1.default.setup(swagger_json_1.default));
    }
    const api = express_1.default.Router();
    api.use('/auth', rateLimit_middleware_1.authRateLimit);
    api.use('/auth/login', rateLimit_middleware_1.loginRateLimit);
    api.use(rateLimit_middleware_1.generalRateLimit);
    api.use((0, auth_routes_1.createAuthRouter)());
    api.use((0, admin_routes_1.createAdminRouter)());
    api.use((0, radio_routes_1.createRadioRouter)());
    (0, routes_1.RegisterRoutes)(api);
    app.use(api);
    app.use(notFound_middleware_1.notFoundMiddleware);
    app.use(error_middleware_1.errorMiddleware);
    return app;
}
