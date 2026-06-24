import { z } from 'zod';

const emailOrUsername = z
    .string()
    .min(3)
    .max(254)
    .transform((v) => v.trim().toLowerCase());

export const registerSchema = z
    .object({
        email: z.string().email().max(254).transform((v) => v.toLowerCase()),
        displayName: z.string().trim().min(1).max(80).optional(),
        password: z.string().min(8).max(128),
    })
    .or(
        z.object({
            username: emailOrUsername,
            password: z.string().min(8).max(128),
        }),
    )
    .transform((input) =>
        'email' in input
            ? input
            : {
                  email: input.username,
                  password: input.password,
              },
    );

export const loginSchema = z
    .object({
        email: z.string().email().max(254).transform((v) => v.toLowerCase()),
        password: z.string().min(8).max(128),
    })
    .or(
        z.object({
            username: emailOrUsername,
            password: z.string().min(8).max(128),
        }),
    )
    .transform((input) =>
        'email' in input
            ? input
            : {
                  email: input.username,
                  password: input.password,
              },
    );
