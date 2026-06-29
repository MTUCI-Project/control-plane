"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserPublicById = getUserPublicById;
exports.getUserSelf = getUserSelf;
exports.getUserRoleKeys = getUserRoleKeys;
const prisma_1 = require("../../lib/prisma");
const permissions_1 = require("../auth/permissions");
const principal_1 = require("../auth/principal");
async function canReadDeletedUsers(principal) {
    if (!principal?.id)
        return false;
    const perms = await (0, principal_1.getPrincipalPermissions)(principal);
    return perms.includes(permissions_1.Permission.USERS_READ_DELETED);
}
async function getUserPublicById(params) {
    const user = await prisma_1.prisma.user.findUnique({
        where: { id: params.userId },
        select: {
            id: true,
            displayName: true,
            createdAt: true,
            deletedAt: true,
        },
    });
    if (!user)
        return null;
    if (user.deletedAt) {
        const allowed = await canReadDeletedUsers(params.principal);
        if (!allowed)
            return null;
    }
    return { ...user };
}
async function getUserSelf(userId) {
    const user = await prisma_1.prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            email: true,
            displayName: true,
            createdAt: true,
            updatedAt: true,
            isBanned: true,
            deletedAt: true,
        },
    });
    if (!user || user.deletedAt)
        return null;
    return { ...user };
}
async function getUserRoleKeys(userId) {
    const rows = await prisma_1.prisma.roleAssignment.findMany({
        where: { userId },
        select: { role: { select: { key: true, name: true } } },
    });
    return rows.map((r) => r.role.key);
}
