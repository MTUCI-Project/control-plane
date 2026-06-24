import { prisma } from '../../lib/prisma';
import { hashPassword, verifyPassword } from './password.service';
import { signAccessToken, signRefreshToken } from './token.service';
import { apiError } from '../../http/errors/ApiError';

async function assignDefaultRole(userId: string) {
    const role = await prisma.role.findUnique({ where: { key: 'user' } });
    if (!role) return;

    await prisma.roleAssignment.upsert({
        where: { userId_roleId: { userId, roleId: role.id } },
        update: {},
        create: { userId, roleId: role.id },
    });
}

function normalizeLoginEmail(input: { email?: string; username?: string }) {
    return (input.email ?? input.username ?? '').trim().toLowerCase();
}

export async function registerUser(input: {
    email?: string;
    username?: string;
    displayName?: string;
    password: string;
}) {
    const email = normalizeLoginEmail(input);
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

    const token = signAccessToken({ sub: user.id });
    const refreshToken = signRefreshToken({ sub: user.id });

    return { user, token, refreshToken };
}

export async function loginUser(input: { email?: string; username?: string; password: string }) {
    const email = normalizeLoginEmail(input);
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

    const token = signAccessToken({ sub: user.id });
    const refreshToken = signRefreshToken({ sub: user.id });

    return { user, token, refreshToken };
}
