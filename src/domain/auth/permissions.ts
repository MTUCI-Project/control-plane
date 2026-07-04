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

    RUNTIME_READ = 'runtime.read',

    PLAYLISTS_READ = 'playlists.read',
    PLAYLISTS_MANAGE = 'playlists.manage',
    PLAYLISTS_READ_ALL = 'playlists.read_all',
    PLAYLISTS_MANAGE_ALL = 'playlists.manage_all',

    LIBRARY_READ = 'library.read',
    LIBRARY_MANAGE = 'library.manage',

    QUEUE_READ = 'queue.read',
    QUEUE_MANAGE = 'queue.manage',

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

export const ROLE_KEYS = {
    ADMIN: 'admin',
    MODERATOR: 'moderator',
    USER: 'user',
} as const;

export const PERMISSION_DESCRIPTIONS: Record<Permission, string> = {
    [Permission.USERS_READ]: 'Read user profiles in admin/user views.',
    [Permission.USERS_READ_DELETED]: 'Read soft-deleted users and public profiles that are otherwise hidden.',
    [Permission.USERS_BAN]: 'Ban and unban users.',
    [Permission.USERS_MANAGE]: 'Soft-delete and restore users.',

    [Permission.ROLES_READ]: 'Read roles and their assigned permissions.',
    [Permission.ROLES_MANAGE]: 'Create/update/delete roles and role permissions.',
    [Permission.ROLES_ASSIGN]: 'Assign and remove roles from users.',
    [Permission.PERMISSIONS_READ]: 'Read the permission catalog.',

    [Permission.STATIONS_READ]: 'Read own stations and station metadata.',
    [Permission.STATIONS_CREATE]: 'Create own stations.',
    [Permission.STATIONS_UPDATE]: 'Update own station metadata/settings and active playlist.',
    [Permission.STATIONS_DELETE]: 'Soft-delete own stations.',
    [Permission.STATIONS_PLAYBACK]: 'Start, stop and skip playback for own stations.',
    [Permission.STATIONS_READ_ALL]: 'Read stations across all owners in admin views.',
    [Permission.STATIONS_MANAGE_ALL]: 'Update/delete/playback-control stations across all owners.',

    [Permission.RUNTIME_READ]: 'Read private runtime/current-track/dashboard data and private runtime WebSocket for own stations.',

    [Permission.PLAYLISTS_READ]: 'Read playlists and playlist items for own stations.',
    [Permission.PLAYLISTS_MANAGE]: 'Create/update/delete playlists and upload/reorder playlist items for own stations.',
    [Permission.PLAYLISTS_READ_ALL]: 'Read playlists across all owners in moderation/admin views.',
    [Permission.PLAYLISTS_MANAGE_ALL]: 'Manage playlists across all owners.',

    [Permission.LIBRARY_READ]: 'Read uploaded audio library tracks available to the current user.',
    [Permission.LIBRARY_MANAGE]: 'Edit/delete uploaded library tracks available to the current user.',

    [Permission.QUEUE_READ]: 'Read the editable active-playlist queue for own stations.',
    [Permission.QUEUE_MANAGE]: 'Reorder, remove, add-next and shuffle the active-playlist queue for own stations.',

    [Permission.SCHEDULES_MANAGE]: 'Read and replace daily playlist schedules for own stations.',

    [Permission.ANNOUNCEMENTS_MANAGE]: 'Create/read announcement jobs for own stations.',
    [Permission.ANNOUNCEMENTS_MANAGE_ALL]: 'Manage announcement jobs across all owners.',

    [Permission.ENGINE_EVENTS_READ]: 'Read own station radio-engine events.',
    [Permission.ENGINE_EVENTS_READ_ALL]: 'Read radio-engine events across all stations in admin views.',
};

export const USER_ROLE_PERMISSIONS: Permission[] = [
    Permission.USERS_READ,
    Permission.STATIONS_READ,
    Permission.STATIONS_CREATE,
    Permission.STATIONS_UPDATE,
    Permission.STATIONS_DELETE,
    Permission.STATIONS_PLAYBACK,
    Permission.RUNTIME_READ,
    Permission.PLAYLISTS_READ,
    Permission.PLAYLISTS_MANAGE,
    Permission.LIBRARY_READ,
    Permission.LIBRARY_MANAGE,
    Permission.QUEUE_READ,
    Permission.QUEUE_MANAGE,
    Permission.SCHEDULES_MANAGE,
    Permission.ANNOUNCEMENTS_MANAGE,
    Permission.ENGINE_EVENTS_READ,
];

export const MODERATOR_ROLE_PERMISSIONS: Permission[] = [
    Permission.USERS_READ,
    Permission.USERS_READ_DELETED,
    Permission.USERS_BAN,
    Permission.ROLES_READ,
    Permission.PERMISSIONS_READ,
    Permission.STATIONS_READ_ALL,
    Permission.PLAYLISTS_READ_ALL,
    Permission.ENGINE_EVENTS_READ_ALL,
];
