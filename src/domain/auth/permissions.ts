/**
 * permission-keys.
 * Used in:
 * - @Security(...)
 * - Services
 * - Seed
 */
export enum Permission {
    USERS_READ = 'users.read',
    USERS_READ_DELETED = 'users.read_deleted',
    USERS_BAN = 'users.ban',
    USERS_MANAGE = 'users.manage',

    ROLES_READ = 'roles.read',
    ROLES_MANAGE = 'roles.manage',
    ROLES_ASSIGN = 'roles.assign',
    PERMISSIONS_READ = 'permissions.read',

    STATIONS_READ = 'stations.read',
    STATIONS_CREATE = 'stations.create',
    STATIONS_UPDATE = 'stations.update',
    STATIONS_DELETE = 'stations.delete',
    STATIONS_PLAYBACK = 'stations.playback',
    STATIONS_READ_ALL = 'stations.read_all',
    STATIONS_MANAGE_ALL = 'stations.manage_all',

    PLAYLISTS_READ = 'playlists.read',
    PLAYLISTS_MANAGE = 'playlists.manage',
    PLAYLISTS_READ_ALL = 'playlists.read_all',
    PLAYLISTS_MANAGE_ALL = 'playlists.manage_all',

    SCHEDULES_MANAGE = 'schedules.manage',

    ANNOUNCEMENTS_MANAGE = 'announcements.manage',
    ANNOUNCEMENTS_MANAGE_ALL = 'announcements.manage_all',

    ENGINE_EVENTS_READ = 'engine_events.read',
    ENGINE_EVENTS_READ_ALL = 'engine_events.read_all',
}

export enum Scope {
    /** Service scope: forces loading permissions into req.user.permissions */
    LOAD_PERMISSIONS = 'auth.load_permissions',
}
