"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.makeReq = makeReq;
exports.makeRes = makeRes;
function makeReq(partial) {
    const base = {
        path: '/x',
        method: 'GET',
        headers: {},
        socket: {},
        header(name) {
            const key = name.toLowerCase();
            return this.headers?.[key];
        },
    };
    return { ...base, ...partial };
}
function makeRes() {
    const headers = {};
    let statusCode = 200;
    let jsonBody;
    const res = {
        status(code) {
            statusCode = code;
            return res;
        },
        json(body) {
            jsonBody = body;
            return res;
        },
        setHeader(name, value) {
            headers[String(name).toLowerCase()] = Array.isArray(value)
                ? value.join(', ')
                : String(value);
            return res;
        },
    };
    return {
        res: res,
        get statusCode() {
            return statusCode;
        },
        get jsonBody() {
            return jsonBody;
        },
        get headers() {
            return headers;
        },
    };
}
