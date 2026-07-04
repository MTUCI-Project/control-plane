import { describe, expect, it } from 'vitest';

import { userIdParamsSchema } from '../../../http/schemas/user.schemas';

describe('http/schemas/user.schemas', () => {
    it('accepts uuid user ids and rejects non-uuid params', () => {
        expect(
            userIdParamsSchema.parse({ id: '550e8400-e29b-41d4-a716-446655440000' }),
        ).toEqual({ id: '550e8400-e29b-41d4-a716-446655440000' });
        expect(() => userIdParamsSchema.parse({ id: 'u1' })).toThrow();
    });
});
