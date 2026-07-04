import 'dotenv/config';
import { prisma } from '../src/lib/prisma';
import { hashPassword } from '../src/domain/auth/password.service';
import { env } from '../src/config/env';
import {
    MODERATOR_ROLE_PERMISSIONS,
    Permission,
    PERMISSION_DESCRIPTIONS,
    ROLE_KEYS,
    USER_ROLE_PERMISSIONS,
} from '../src/domain/auth/permissions';

async function upsertUser(params: {
    email: string;
    displayName?: string;
    password: string;
    deleted?: boolean;
}) {
    const passwordHash = await hashPassword(params.password);

    return prisma.user.upsert({
        where: { email: params.email },
        update: {
            email: params.email,
            displayName: params.displayName ?? null,
            password: passwordHash,
            deletedAt: params.deleted ? new Date() : null,
        },
        create: {
            email: params.email,
            displayName: params.displayName ?? null,
            password: passwordHash,
            deletedAt: params.deleted ? new Date() : null,
        },
    });
}

async function upsertRole(params: {
    key: string;
    name: string;
    description?: string;
    isSystem?: boolean;
}) {
    return prisma.role.upsert({
        where: { key: params.key },
        update: {
            name: params.name,
            description: params.description ?? null,
            isSystem: params.isSystem ?? true,
        },
        create: {
            key: params.key,
            name: params.name,
            description: params.description ?? null,
            isSystem: params.isSystem ?? true,
        },
    });
}

async function ensurePermissions() {
    const keys = Object.values(Permission);

    await Promise.all(
        keys.map((key) =>
            prisma.permission.upsert({
                where: { key },
                update: { description: PERMISSION_DESCRIPTIONS[key] },
                create: { key, description: PERMISSION_DESCRIPTIONS[key] },
            }),
        ),
    );

    const rows = await prisma.permission.findMany({
        where: { key: { in: keys } },
        select: { id: true, key: true },
    });

    return new Map(rows.map((p) => [p.key, p.id]));
}

async function setRolePermissions(
    roleId: string,
    permKeys: string[],
    permIdByKey: Map<string, string>,
) {
    await prisma.rolePermission.createMany({
        data: permKeys.map((k) => ({
            roleId,
            permissionId: permIdByKey.get(k)!,
        })),
        skipDuplicates: true,
    });
}

async function assignRole(params: {
    userId: string;
    roleId: string;
    createdById?: string;
}) {
    await prisma.roleAssignment.upsert({
        where: {
            userId_roleId: { userId: params.userId, roleId: params.roleId },
        },
        update: {},
        create: {
            userId: params.userId,
            roleId: params.roleId,
            createdById: params.createdById ?? null,
        },
    });
}

async function main() {
    console.log('🌱 Seeding...');

    const permIdByKey = await ensurePermissions();

    // ===== ROLES =====
    const adminRole = await upsertRole({
        key: ROLE_KEYS.ADMIN,
        name: 'Admin',
        description: 'Full system access. Has every permission.',
        isSystem: true,
    });
    const userRole = await upsertRole({
        key: ROLE_KEYS.USER,
        name: 'User',
        description: 'Default role for new registrations. Can manage own stations, library, queue and playback.',
        isSystem: true,
    });
    const moderatorRole = await upsertRole({
        key: ROLE_KEYS.MODERATOR,
        name: 'Moderator',
        description: 'Read/moderation access across users, stations and engine events without full mutation rights.',
        isSystem: true,
    });

    const allPerms = Object.values(Permission);

    await setRolePermissions(adminRole.id, allPerms, permIdByKey);

    await setRolePermissions(
        moderatorRole.id,
        MODERATOR_ROLE_PERMISSIONS,
        permIdByKey,
    );

    await setRolePermissions(userRole.id, USER_ROLE_PERMISSIONS, permIdByKey);

    // ===== USERS =====

    if (env.SEED_DEV_USERS === 'true') {
        const admin = await upsertUser({
            email: env.SEED_ADMIN_EMAIL,
            displayName: 'Admin',
            password: env.SEED_ADMIN_PASSWORD,
        });

        const regular = await upsertUser({
            email: env.SEED_USER_EMAIL,
            displayName: 'User',
            password: env.SEED_USER_PASSWORD,
        });

        const deletedUser = await upsertUser({
            email: env.SEED_DELETED_EMAIL,
            displayName: 'Deleted user',
            password: env.SEED_DELETED_PASSWORD,
            deleted: true,
        });

        await assignRole({
            userId: admin.id,
            roleId: adminRole.id,
            createdById: admin.id,
        });
        await assignRole({
            userId: regular.id,
            roleId: userRole.id,
            createdById: admin.id,
        });
        await assignRole({
            userId: deletedUser.id,
            roleId: userRole.id,
            createdById: admin.id,
        });

        console.log('Users:', [
            {
                email: admin.email,
                roles: ['admin'],
                deletedAt: admin.deletedAt,
            },
            {
                email: regular.email,
                roles: ['user'],
                deletedAt: regular.deletedAt,
            },
            {
                email: deletedUser.email,
                roles: ['user'],
                deletedAt: deletedUser.deletedAt,
            },
        ]);
    }

    console.log('✅ Seed done');
}

main()
    .catch((e) => {
        console.error('❌ Seed failed', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
