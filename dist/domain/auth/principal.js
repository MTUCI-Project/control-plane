"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrincipalPermissions = getPrincipalPermissions;
const prisma_1 = require("../../lib/prisma");
async function getPrincipalPermissions(principal) {
    if (!principal?.id)
        return [];
    if (Array.isArray(principal.permissions)) {
        return principal.permissions;
    }
    const rows = await prisma_1.prisma.permission.findMany({
        where: {
            roles: {
                some: {
                    role: {
                        assignments: { some: { userId: principal.id } },
                    },
                },
            },
        },
        select: { key: true },
    });
    return Array.from(new Set(rows.map((r) => r.key)));
}
