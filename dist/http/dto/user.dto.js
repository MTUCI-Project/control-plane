"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toUserPublicDTO = toUserPublicDTO;
exports.toUserSelfDTO = toUserSelfDTO;
function toUserPublicDTO(u) {
    return {
        id: u.id,
        displayName: u.displayName ?? null,
        createdAt: new Date(u.createdAt).toISOString(),
    };
}
function toUserSelfDTO(u) {
    return {
        id: u.id,
        email: u.email,
        displayName: u.displayName ?? null,
        createdAt: new Date(u.createdAt).toISOString(),
        updatedAt: new Date(u.updatedAt).toISOString(),
        isBanned: !!u.isBanned,
        roles: Array.isArray(u.roles) ? u.roles : [],
        permissions: Array.isArray(u.permissions) ? u.permissions : [],
    };
}
