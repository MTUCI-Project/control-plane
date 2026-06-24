/**
 * permission-keys.
 * Used in:
 * - @Security(...)
 * - Services
 * - Seed
 */
export enum Permission {
    /** Read basic user profile */
    USERS_READ = 'users.read',

    /** View soft-deleted users */
    USERS_READ_DELETED = 'users.read_deleted',

    /** Ban/unban users */
    USERS_BAN = 'users.ban',

    /** Assign roles to users */
    ROLES_ASSIGN = 'roles.assign',

    /** Manage own stations */
    STATIONS_MANAGE = 'stations.manage',

    /** View all stations as administrator */
    STATIONS_READ_ALL = 'stations.read_all',

    /** Manage all stations as administrator */
    STATIONS_MANAGE_ALL = 'stations.manage_all',

    /** Manage playlists */
    PLAYLISTS_MANAGE = 'playlists.manage',

    /** Manage announcements */
    ANNOUNCEMENTS_MANAGE = 'announcements.manage',
}

export enum Scope {
    /** Service scope: forces loading permissions into req.user.permissions */
    LOAD_PERMISSIONS = 'auth.load_permissions',
}
