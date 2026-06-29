"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireCurrentUser = requireCurrentUser;
const prisma_1 = require("../../lib/prisma");
const ApiError_1 = require("../errors/ApiError");
async function requireCurrentUser(req) {
    if (!req.user?.id)
        throw (0, ApiError_1.apiError)(401, 'UNAUTHORIZED', 'Missing auth');
    const user = await prisma_1.prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user || user.deletedAt)
        throw (0, ApiError_1.apiError)(401, 'UNAUTHORIZED', 'User not found');
    req.currentUser = user;
    return user;
}
