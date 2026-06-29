"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prismaMock = void 0;
const vitest_1 = require("vitest");
exports.prismaMock = {
    user: {
        create: vitest_1.vi.fn(),
        findUnique: vitest_1.vi.fn(),
    },
    role: {
        findUnique: vitest_1.vi.fn(),
    },
    roleAssignment: {
        upsert: vitest_1.vi.fn(),
        findMany: vitest_1.vi.fn(),
    },
    permission: {
        findMany: vitest_1.vi.fn(),
    },
};
