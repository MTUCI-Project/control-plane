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

import { UsersController } from '../../../http/controllers/user.controller';

describe('UsersController', () => {
    it('can be constructed by tsoa', () => {
        expect(new UsersController()).toBeInstanceOf(UsersController);
    });
});
