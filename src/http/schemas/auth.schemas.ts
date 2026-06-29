import { z } from 'zod';

const email = z
    .string()
    .email()
    .max(254)
    .transform((v) => v.trim().toLowerCase());

export const registerSchema = z.object({
    email,
    displayName: z.string().trim().min(1).max(80).optional(),
    password: z.string().min(8).max(128),
});

export const loginSchema = z.object({
    email,
    password: z.string().min(8).max(128),
});
