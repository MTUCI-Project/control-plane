import type { EngineEventDTO, StationDTO } from './radio.dto';

export type AdminUserListItemDTO = {
    id: string;
    email: string;
    displayName: string | null;
    isBanned: boolean;
    createdAt: Date;
    updatedAt: Date;
    deletedAt: Date | null;
};

export type AdminUserDTO = AdminUserListItemDTO & {
    assignments: Array<{
        role: {
            id: string;
            key: string;
            name: string;
        };
    }>;
};

export type PermissionDTO = {
    id: string;
    key: string;
    description: string | null;
    createdAt: Date;
    updatedAt: Date;
};

export type RoleDTO = {
    id: string;
    key: string;
    name: string;
    description: string | null;
    isSystem: boolean;
    createdAt: Date;
    updatedAt: Date;
    permissions?: Array<{
        permission: PermissionDTO;
    }>;
};

export type AssignRoleBodyDTO = {
    roleId?: string;
    roleKey?: string;
};

export type RoleAssignmentDTO = {
    id: string;
    userId: string;
    roleId: string;
    createdAt: Date;
    createdById: string | null;
};

export type AdminStationDTO = StationDTO & {
    owner?: {
        id: string;
        email: string;
        displayName: string | null;
    };
    pendingPlaylist?: any;
};

export type AdminEngineEventDTO = EngineEventDTO;
