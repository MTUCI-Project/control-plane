import { prisma } from '../../lib/prisma';
import { hashPassword, verifyPassword } from './password.service';
import { signAccessToken, signRefreshToken } from './token.service';
import { apiError } from '../../http/errors/ApiError';
import { getUserAuthProfile } from '../users/user.service';
import {
    PERMISSION_DESCRIPTIONS,
    ROLE_KEYS,
    USER_ROLE_PERMISSIONS,
} from './permissions';

async function ensureDefaultUserRole() {
    const permissions = USER_ROLE_PERMISSIONS;

    await prisma.permission.createMany({
        data: permissions.map((key) => ({
            key,
            description: PERMISSION_DESCRIPTIONS[key],
        })),
        skipDuplicates: true,
    });

    const role = await prisma.role.upsert({
        where: { key: ROLE_KEYS.USER },
        update: {
            name: 'User',
            description: 'Default role for newly registered users.',
            isSystem: true,
        },
        create: {
            key: ROLE_KEYS.USER,
            name: 'User',
            description: 'Default role for newly registered users.',
            isSystem: true,
        },
    });

    const rows = await prisma.permission.findMany({
        where: { key: { in: permissions } },
        select: { id: true, key: true },
    });
    const idByKey = new Map(rows.map((p: { id: string; key: string }) => [p.key, p.id]));

    const rolePermissionRows = permissions
        .map((key) => idByKey.get(key))
        .filter((permissionId): permissionId is string => Boolean(permissionId))
        .map((permissionId) => ({ roleId: role.id, permissionId }));

    if (rolePermissionRows.length) {
        await prisma.rolePermission.createMany({
            data: rolePermissionRows,
            skipDuplicates: true,
        });
    }

    return role;
}

async function assignDefaultRole(userId: string) {
    const role = await ensureDefaultUserRole();

    await prisma.roleAssignment.upsert({
        where: { userId_roleId: { userId, roleId: role.id } },
        update: {},
        create: { userId, roleId: role.id },
    });
}

export async function registerUser(input: {
    email: string;
    displayName?: string;
    password: string;
}) {
    const email = input.email.trim().toLowerCase();
    if (!email) {
        throw apiError(400, 'INVALID_EMAIL', 'Email is required');
    }
    const passwordHash = await hashPassword(input.password);

    const user = await prisma.user.create({
        data: {
            email,
            displayName: input.displayName ?? null,
            password: passwordHash,
        },
    });

    await assignDefaultRole(user.id);

    const profile = await getUserAuthProfile(user.id);
    if (!profile) {
        throw apiError(500, 'USER_PROFILE_NOT_FOUND', 'Created user profile not found');
    }

    const token = signAccessToken({ sub: user.id });
    const refreshToken = signRefreshToken({ sub: user.id });

    return { user: profile, token, refreshToken };
}

export async function loginUser(input: { email: string; password: string }) {
    const email = input.email.trim().toLowerCase();
    if (!email) {
        throw apiError(400, 'INVALID_EMAIL', 'Email is required');
    }
    const user = await prisma.user.findUnique({
        where: { email },
        select: {
            id: true,
            email: true,
            displayName: true,
            password: true,
            deletedAt: true,
            isBanned: true,
            createdAt: true,
            updatedAt: true,
        },
    });

    if (!user || user.deletedAt) {
        throw apiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }
    if (user.isBanned) {
        throw apiError(403, 'BANNED', 'User is banned');
    }

    const ok = await verifyPassword(user.password, input.password);
    if (!ok) {
        throw apiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const profile = await getUserAuthProfile(user.id);
    if (!profile) {
        throw apiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const token = signAccessToken({ sub: user.id });
    const refreshToken = signRefreshToken({ sub: user.id });

    return { user: profile, token, refreshToken };
}
