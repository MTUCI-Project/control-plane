"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
vitest_1.vi.mock('argon2', () => {
    return {
        default: {
            hash: vitest_1.vi.fn(async (password) => `hashed:${password}`),
            verify: vitest_1.vi.fn(async (hash, password) => hash === `hashed:${password}`),
        },
    };
});
const argon2_1 = __importDefault(require("argon2"));
const password_service_1 = require("../../domain/auth/password.service");
(0, vitest_1.describe)('domain/auth/password.service', () => {
    (0, vitest_1.it)('hashPassword proxies to argon2.hash', async () => {
        await (0, vitest_1.expect)((0, password_service_1.hashPassword)('secret')).resolves.toBe('hashed:secret');
        (0, vitest_1.expect)(argon2_1.default.hash).toHaveBeenCalledTimes(1);
        (0, vitest_1.expect)(argon2_1.default.hash).toHaveBeenCalledWith('secret');
    });
    (0, vitest_1.it)('verifyPassword proxies to argon2.verify', async () => {
        await (0, vitest_1.expect)((0, password_service_1.verifyPassword)('hashed:ok', 'ok')).resolves.toBe(true);
        await (0, vitest_1.expect)((0, password_service_1.verifyPassword)('hashed:no', 'ok')).resolves.toBe(false);
        (0, vitest_1.expect)(argon2_1.default.verify).toHaveBeenCalledTimes(2);
        (0, vitest_1.expect)(argon2_1.default.verify).toHaveBeenNthCalledWith(1, 'hashed:ok', 'ok');
        (0, vitest_1.expect)(argon2_1.default.verify).toHaveBeenNthCalledWith(2, 'hashed:no', 'ok');
    });
});
