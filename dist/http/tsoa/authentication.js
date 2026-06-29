"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.expressAuthentication = expressAuthentication;
const token_service_1 = require("../../domain/auth/token.service");
const ApiError_1 = require("../errors/ApiError");
const env_1 = require("../../config/env");
const prisma_1 = require("../../lib/prisma");
const permissions_1 = require("../../domain/auth/permissions");
function readAccessTokenFromCookie(req) {
    const token = req.cookies?.accessToken;
    if (typeof token !== 'string')
        return null;
    const t = token.trim();
    return t ? t : null;
}
function readBearerFallback(req) {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer '))
        return null;
    const token = header.slice('Bearer '.length).trim();
    return token || null;
}
async function loadUserMinimal(userId) {
    return prisma_1.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, deletedAt: true },
    });
}
async function loadUserPermissions(userId) {
    const rows = await prisma_1.prisma.permission.findMany({
        where: {
            roles: {
                some: {
                    role: { assignments: { some: { userId } } },
                },
            },
        },
        select: { key: true },
    });
    return Array.from(new Set(rows.map((r) => r.key)));
}
function hasAll(perms, required) {
    const set = new Set(perms);
    return required.every((p) => set.has(p));
}
function splitScopes(scopes) {
    const requiredPerms = [];
    let forceLoad = false;
    for (const s of scopes ?? []) {
        if (s === permissions_1.Scope.LOAD_PERMISSIONS)
            forceLoad = true;
        else
            requiredPerms.push(s);
    }
    return { requiredPerms, forceLoad };
}
/**
 * - cookieAuth: token required, missing/deleted user => 401
 * - optionalCookieAuth: token optional, missing/deleted user => undefined (guest)
 *
 * scopes:
 * - permission keys (checked)
 * - plus optional service scope: "auth.load_permissions" (forces loading permissions into principal)
 */
async function expressAuthentication(req, securityName, scopes) {
    const token = readAccessTokenFromCookie(req) ??
        (env_1.env.NODE_ENV !== 'production' ? readBearerFallback(req) : null);
    const { requiredPerms, forceLoad } = splitScopes(scopes);
    const needPerms = forceLoad || requiredPerms.length > 0;
    if (securityName === 'optionalCookieAuth') {
        if (!token)
            return undefined;
        try {
            const payload = await (0, token_service_1.verifyAccessToken)(token);
            const u = await loadUserMinimal(payload.sub);
            if (!u || u.deletedAt)
                return undefined;
            const principal = { id: u.id };
            if (needPerms) {
                const permissions = await loadUserPermissions(u.id);
                if (requiredPerms.length &&
                    !hasAll(permissions, requiredPerms)) {
                    throw (0, ApiError_1.apiError)(403, 'FORBIDDEN', 'Missing permissions', {
                        required: requiredPerms,
                    });
                }
                principal.permissions = permissions;
            }
            return principal;
        }
        catch (e) {
            if (e?.status === 403)
                throw e;
            return undefined;
        }
    }
    if (securityName === 'cookieAuth') {
        if (!token)
            throw (0, ApiError_1.apiError)(401, 'UNAUTHORIZED', 'Missing access token');
        const payload = await (0, token_service_1.verifyAccessToken)(token);
        const u = await loadUserMinimal(payload.sub);
        if (!u || u.deletedAt) {
            throw (0, ApiError_1.apiError)(401, 'UNAUTHORIZED', 'User not found');
        }
        const principal = { id: u.id };
        if (needPerms) {
            const permissions = await loadUserPermissions(u.id);
            if (requiredPerms.length && !hasAll(permissions, requiredPerms)) {
                throw (0, ApiError_1.apiError)(403, 'FORBIDDEN', 'Missing permissions', {
                    required: requiredPerms,
                });
            }
            principal.permissions = permissions;
        }
        return principal;
    }
    throw (0, ApiError_1.apiError)(401, 'UNAUTHORIZED', 'Unknown security scheme');
}
