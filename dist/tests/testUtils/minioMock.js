"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.minioMock = void 0;
const vitest_1 = require("vitest");
exports.minioMock = {
    bucketExists: vitest_1.vi.fn(),
    makeBucket: vitest_1.vi.fn(),
};
