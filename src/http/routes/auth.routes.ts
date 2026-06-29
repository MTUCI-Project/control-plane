import { Router } from 'express';
import { env } from '../../config/env';
import { registerSchema, loginSchema } from '../schemas/auth.schemas';
import { loginUser, registerUser } from '../../domain/auth/auth.service';
import {
    signAccessToken,
    signRefreshToken,
    verifyAccessToken,
    verifyRefreshToken,
} from '../../domain/auth/token.service';
import { revokeToken } from '../../domain/auth/tokenBlacklist.service';
import { toAuthResponseDTO } from '../dto/auth.dto';
import { apiError } from '../errors/ApiError';
import { asyncRoute } from './common';

function wantsTokensInBody(req: any) {
    const header = String(req.headers['x-client-type'] ?? '').toLowerCase();
    return header === 'mobile' || header === 'bearer' || req.query.tokens === 'body';
}

function setAuthCookies(res: any, accessToken: string, refreshToken: string) {
    const isProd = env.NODE_ENV === 'production';
    res.cookie('accessToken', accessToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: 'lax',
        path: '/',
        maxAge: env.JWT_EXPIRES_IN * 1000,
    });
    res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: 'lax',
        path: '/',
        maxAge: env.JWT_REFRESH_EXPIRES_IN * 1000,
    });
}

function clearAuthCookies(res: any) {
    res.cookie('accessToken', '', { path: '/', maxAge: 0 });
    res.cookie('refreshToken', '', { path: '/', maxAge: 0 });
}

function authResponse(req: any, res: any, result: any, status = 200) {
    setAuthCookies(res, result.token, result.refreshToken);
    return res.status(status).json(
        toAuthResponseDTO({
            user: result.user,
            ...(wantsTokensInBody(req)
                ? {
                      accessToken: result.token,
                      refreshToken: result.refreshToken,
                  }
                : {}),
        }),
    );
}

export function createAuthRouter() {
    const router = Router();

    router.post(
        '/auth/register',
        asyncRoute(async (req, res) => {
            const data = registerSchema.parse(req.body);
            const result = await registerUser(data);
            authResponse(req, res, result, 201);
        }),
    );

    router.post(
        '/auth/login',
        asyncRoute(async (req, res) => {
            const data = loginSchema.parse(req.body);
            const result = await loginUser(data);
            authResponse(req, res, result);
        }),
    );

    router.post(
        '/auth/refresh',
        asyncRoute(async (req, res) => {
            const refreshToken =
                (req as any).cookies?.refreshToken ??
                (typeof req.body?.refreshToken === 'string'
                    ? req.body.refreshToken
                    : undefined);
            if (!refreshToken) {
                throw apiError(401, 'UNAUTHORIZED', 'Missing refresh token');
            }

            const payload = await verifyRefreshToken(refreshToken);
            await revokeToken({
                kind: 'refresh',
                jti: payload.jti,
                exp: payload.exp,
            });

            const token = signAccessToken({ sub: payload.sub });
            const newRefresh = signRefreshToken({ sub: payload.sub });
            setAuthCookies(res, token, newRefresh);

            res.json({
                status: 'ok',
                ...(wantsTokensInBody(req)
                    ? { accessToken: token, refreshToken: newRefresh }
                    : {}),
            });
        }),
    );

    router.post(
        '/auth/logout',
        asyncRoute(async (req, res) => {
            const accessToken = (req as any).cookies?.accessToken as
                | string
                | undefined;
            const refreshToken =
                ((req as any).cookies?.refreshToken as string | undefined) ??
                (typeof req.body?.refreshToken === 'string'
                    ? req.body.refreshToken
                    : undefined);

            if (accessToken) {
                try {
                    const p = await verifyAccessToken(accessToken);
                    await revokeToken({ kind: 'access', jti: p.jti, exp: p.exp });
                } catch {}
            }
            if (refreshToken) {
                try {
                    const p = await verifyRefreshToken(refreshToken);
                    await revokeToken({
                        kind: 'refresh',
                        jti: p.jti,
                        exp: p.exp,
                    });
                } catch {}
            }

            clearAuthCookies(res);
            res.json({ status: 'ok' });
        }),
    );

    return router;
}
