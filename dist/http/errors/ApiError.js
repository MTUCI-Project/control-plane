"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiError = void 0;
exports.apiError = apiError;
exports.isApiError = isApiError;
class ApiError extends Error {
    status;
    code;
    details;
    constructor(status, code, message, details) {
        super(message ?? code);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
        this.details = details;
    }
}
exports.ApiError = ApiError;
function apiError(status, code, message, details) {
    return new ApiError(status, code, message, details);
}
function isApiError(err) {
    return (typeof err === 'object' &&
        err !== null &&
        err.name === 'ApiError' &&
        typeof err.status === 'number' &&
        typeof err.code === 'string');
}
