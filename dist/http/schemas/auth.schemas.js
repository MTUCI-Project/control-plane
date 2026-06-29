"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loginSchema = exports.registerSchema = void 0;
const zod_1 = require("zod");
const email = zod_1.z
    .string()
    .email()
    .max(254)
    .transform((v) => v.trim().toLowerCase());
exports.registerSchema = zod_1.z.object({
    email,
    displayName: zod_1.z.string().trim().min(1).max(80).optional(),
    password: zod_1.z.string().min(8).max(128),
});
exports.loginSchema = zod_1.z.object({
    email,
    password: zod_1.z.string().min(8).max(128),
});
