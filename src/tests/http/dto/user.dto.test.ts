import { describe, expect, it } from 'vitest';

import { toUserPublicDTO, toUserSelfDTO } from '../../../http/dto/user.dto';

describe('http/dto/user.dto', () => {
    it('maps public user dates and nullable display name', () => {
        expect(
            toUserPublicDTO({
                id: 'u1',
                displayName: undefined,
                createdAt: '2026-07-03T00:00:00.000Z',
            }),
        ).toEqual({
            id: 'u1',
            displayName: null,
            createdAt: '2026-07-03T00:00:00.000Z',
        });
    });

    it('defaults roles and permissions to empty arrays for auth responses', () => {
        const dto = toUserSelfDTO({
            id: 'u1',
            email: 'user@example.local',
            createdAt: '2026-07-03T00:00:00.000Z',
            updatedAt: '2026-07-03T00:00:00.000Z',
            isBanned: false,
        });

        expect(dto.roles).toEqual([]);
        expect(dto.permissions).toEqual([]);
    });
});
