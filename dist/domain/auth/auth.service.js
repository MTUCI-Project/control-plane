"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerUser = registerUser;
exports.loginUser = loginUser;
const prisma_1 = require("../../lib/prisma");
const password_service_1 = require("./password.service");
const token_service_1 = require("./token.service");
const ApiError_1 = require("../../http/errors/ApiError");
async function assignDefaultRole(userId) {
    const role = await prisma_1.prisma.role.findUnique({ where: { key: 'user' } });
    if (!role)
        return;
    await prisma_1.prisma.roleAssignment.upsert({
        where: { userId_roleId: { userId, roleId: role.id } },
        update: {},
        create: { userId, roleId: role.id },
    });
}
async function registerUser(input) {
    const email = input.email.trim().toLowerCase();
    if (!email) {
        throw (0, ApiError_1.apiError)(400, 'INVALID_EMAIL', 'Email is required');
    }
    const passwordHash = await (0, password_service_1.hashPassword)(input.password);
    const user = await prisma_1.prisma.user.create({
        data: {
            email,
            displayName: input.displayName ?? null,
            password: passwordHash,
        },
    });
    await assignDefaultRole(user.id);
    const token = (0, token_service_1.signAccessToken)({ sub: user.id });
    const refreshToken = (0, token_service_1.signRefreshToken)({ sub: user.id });
    return { user, token, refreshToken };
}
async function loginUser(input) {
    const email = input.email.trim().toLowerCase();
    if (!email) {
        throw (0, ApiError_1.apiError)(400, 'INVALID_EMAIL', 'Email is required');
    }
    const user = await prisma_1.prisma.user.findUnique({
        where: { email },
        select: {
            id: true,
            email: true,
            displayName: true,
            password: true,
            deletedAt: true,
            isBanned: true,
            createdAt: true,
            updatedAt: true,
        },
    });
    if (!user || user.deletedAt) {
        throw (0, ApiError_1.apiError)(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }
    if (user.isBanned) {
        throw (0, ApiError_1.apiError)(403, 'BANNED', 'User is banned');
    }
    const ok = await (0, password_service_1.verifyPassword)(user.password, input.password);
    if (!ok) {
        throw (0, ApiError_1.apiError)(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }
    const token = (0, token_service_1.signAccessToken)({ sub: user.id });
    const refreshToken = (0, token_service_1.signRefreshToken)({ sub: user.id });
    return { user, token, refreshToken };
}
