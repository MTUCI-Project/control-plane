import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { parseBody, parseParams, parseQuery } from '../../../http/utils/parse';

describe('http/utils/parse', () => {
    it('returns parsed data on success', () => {
        const schema = z.object({ limit: z.coerce.number().int() });
        expect(parseQuery(schema, { limit: '10' })).toEqual({ limit: 10 });
    });

    it('throws ApiError with VALIDATION_ERROR on invalid body', () => {
        const schema = z.object({ email: z.string().email() });
        expect(() => parseBody(schema, { email: 'bad' })).toThrowError(
            /Invalid request body/,
        );
    });

    it('labels invalid route params separately', () => {
        const schema = z.object({ id: z.string().uuid() });
        expect(() => parseParams(schema, { id: 'x' })).toThrowError(
            /Invalid route parameters/,
        );
    });
});
