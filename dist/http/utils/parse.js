"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseBody = parseBody;
exports.parseQuery = parseQuery;
exports.parseParams = parseParams;
const ApiError_1 = require("../errors/ApiError");
function fail(kind, issues) {
    const message = kind === 'body'
        ? 'Invalid request body'
        : kind === 'query'
            ? 'Invalid query parameters'
            : 'Invalid route parameters';
    throw (0, ApiError_1.apiError)(400, 'VALIDATION_ERROR', message, { issues });
}
/**
 * Parse & validate request body
 */
function parseBody(schema, body) {
    const result = schema.safeParse(body);
    if (!result.success)
        fail('body', result.error.issues);
    return result.data;
}
/**
 * Parse & validate request query
 */
function parseQuery(schema, query) {
    const result = schema.safeParse(query);
    if (!result.success)
        fail('query', result.error.issues);
    return result.data;
}
/**
 * Parse & validate request params
 */
function parseParams(schema, params) {
    const result = schema.safeParse(params);
    if (!result.success)
        fail('params', result.error.issues);
    return result.data;
}
