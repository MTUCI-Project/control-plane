import { vi } from 'vitest';

export const prismaMock = {
    user: {
        create: vi.fn(),
        findUnique: vi.fn(),
    },
    role: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
    },
    roleAssignment: {
        upsert: vi.fn(),
        findMany: vi.fn(),
    },
    rolePermission: {
        createMany: vi.fn(),
    },
    permission: {
        createMany: vi.fn(),
        findMany: vi.fn(),
    },
};
