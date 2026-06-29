"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notFoundMiddleware = notFoundMiddleware;
function notFoundMiddleware(req, res, _next) {
    const requestId = req.requestId;
    res.status(404).json({
        error: {
            code: 'NOT_FOUND',
            message: 'Route not found',
            path: req.path,
            ...(requestId ? { requestId } : {}),
        },
    });
}
