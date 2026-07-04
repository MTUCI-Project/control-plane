import { describe, expect, it, vi } from 'vitest';

vi.mock('@prisma/client', () => ({
    PrismaClient: class PrismaClient {},
    Prisma: {},
}));
vi.mock('../../../lib/prisma', () => ({
    prisma: {
        user: { findUnique: vi.fn() },
        role: { findUnique: vi.fn() },
        roleAssignment: { findMany: vi.fn(), upsert: vi.fn() },
        permission: { findMany: vi.fn() },
    },
}));

import { AuthController } from '../../../http/controllers/auth.controller';

describe('AuthController', () => {
    it('can be constructed by tsoa', () => {
        expect(new AuthController()).toBeInstanceOf(AuthController);
    });
});
