"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Scope = exports.Permission = void 0;
/**
 * permission-keys.
 * Used in:
 * - @Security(...)
 * - Services
 * - Seed
 */
var Permission;
(function (Permission) {
    Permission["USERS_READ"] = "users.read";
    Permission["USERS_READ_DELETED"] = "users.read_deleted";
    Permission["USERS_BAN"] = "users.ban";
    Permission["USERS_MANAGE"] = "users.manage";
    Permission["ROLES_READ"] = "roles.read";
    Permission["ROLES_MANAGE"] = "roles.manage";
    Permission["ROLES_ASSIGN"] = "roles.assign";
    Permission["PERMISSIONS_READ"] = "permissions.read";
    Permission["STATIONS_READ"] = "stations.read";
    Permission["STATIONS_CREATE"] = "stations.create";
    Permission["STATIONS_UPDATE"] = "stations.update";
    Permission["STATIONS_DELETE"] = "stations.delete";
    Permission["STATIONS_PLAYBACK"] = "stations.playback";
    Permission["STATIONS_READ_ALL"] = "stations.read_all";
    Permission["STATIONS_MANAGE_ALL"] = "stations.manage_all";
    Permission["PLAYLISTS_READ"] = "playlists.read";
    Permission["PLAYLISTS_MANAGE"] = "playlists.manage";
    Permission["PLAYLISTS_READ_ALL"] = "playlists.read_all";
    Permission["PLAYLISTS_MANAGE_ALL"] = "playlists.manage_all";
    Permission["SCHEDULES_MANAGE"] = "schedules.manage";
    Permission["ANNOUNCEMENTS_MANAGE"] = "announcements.manage";
    Permission["ANNOUNCEMENTS_MANAGE_ALL"] = "announcements.manage_all";
    Permission["ENGINE_EVENTS_READ"] = "engine_events.read";
    Permission["ENGINE_EVENTS_READ_ALL"] = "engine_events.read_all";
})(Permission || (exports.Permission = Permission = {}));
var Scope;
(function (Scope) {
    /** Service scope: forces loading permissions into req.user.permissions */
    Scope["LOAD_PERMISSIONS"] = "auth.load_permissions";
})(Scope || (exports.Scope = Scope = {}));
