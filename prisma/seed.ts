import 'dotenv/config';
import { prisma } from '../src/lib/prisma';
import { hashPassword } from '../src/domain/auth/password.service';
import { env } from '../src/config/env';
import { Permission } from '../src/domain/auth/permissions';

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
    isSystem?: boolean;
}) {
    return prisma.role.upsert({
        where: { key: params.key },
        update: {
            name: params.name,
            isSystem: params.isSystem ?? true,
        },
        create: {
            key: params.key,
            name: params.name,
            isSystem: params.isSystem ?? true,
        },
    });
}

async function ensurePermissions() {
    const keys = Object.values(Permission);

    await prisma.permission.createMany({
        data: keys.map((key) => ({ key })),
        skipDuplicates: true,
    });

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
        key: 'admin',
        name: 'Admin',
        isSystem: true,
    });
    const userRole = await upsertRole({
        key: 'user',
        name: 'User',
        isSystem: true,
    });
    const moderatorRole = await upsertRole({
        key: 'moderator',
        name: 'Moderator',
        isSystem: true,
    });

    const allPerms = Object.values(Permission);

    await setRolePermissions(adminRole.id, allPerms, permIdByKey);

    await setRolePermissions(
        moderatorRole.id,
        [
            Permission.USERS_READ,
            Permission.USERS_READ_DELETED,
            Permission.USERS_BAN,
            Permission.ROLES_READ,
            Permission.PERMISSIONS_READ,
            Permission.STATIONS_READ_ALL,
            Permission.PLAYLISTS_READ_ALL,
            Permission.ENGINE_EVENTS_READ_ALL,
        ],
        permIdByKey,
    );

    await setRolePermissions(
        userRole.id,
        [
            Permission.USERS_READ,
            Permission.STATIONS_READ,
            Permission.STATIONS_CREATE,
            Permission.STATIONS_UPDATE,
            Permission.STATIONS_DELETE,
            Permission.STATIONS_PLAYBACK,
            Permission.PLAYLISTS_READ,
            Permission.PLAYLISTS_MANAGE,
            Permission.SCHEDULES_MANAGE,
            Permission.ANNOUNCEMENTS_MANAGE,
            Permission.ENGINE_EVENTS_READ,
        ],
        permIdByKey,
    );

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
