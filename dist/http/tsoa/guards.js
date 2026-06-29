"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireNotBanned = requireNotBanned;
exports.requirePermissions = requirePermissions;
const prisma_1 = require("../../lib/prisma");
const ApiError_1 = require("../errors/ApiError");
/**
 * Throws 403 if user is banned.
 */
function requireNotBanned(currentUser) {
    if (!currentUser) {
        throw (0, ApiError_1.apiError)(500, 'INTERNAL_SERVER_ERROR', 'currentUser not loaded');
    }
    if (currentUser.isBanned) {
        throw (0, ApiError_1.apiError)(403, 'BANNED', 'User is banned');
    }
}
/**
 * Throws 403 if user is missing required permissions.
 */
async function requirePermissions(principal, required) {
    if (!principal) {
        throw (0, ApiError_1.apiError)(401, 'UNAUTHORIZED', 'Missing auth');
    }
    if (!required.length)
        return;
    const uniqRequired = Array.from(new Set(required));
    const rows = await prisma_1.prisma.permission.findMany({
        where: {
            key: { in: uniqRequired },
            roles: {
                some: {
                    role: {
                        assignments: {
                            some: { userId: principal.id },
                        },
                    },
                },
            },
        },
        select: { key: true },
    });
    if (rows.length !== uniqRequired.length) {
        throw (0, ApiError_1.apiError)(403, 'FORBIDDEN', 'Missing permissions', {
            required: uniqRequired,
            got: rows.map((r) => r.key),
        });
    }
}
