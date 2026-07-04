import {
    Body,
    Controller,
    Example,
    Post,
    Query,
    Request,
    Response,
    Route,
    Security,
    SuccessResponse,
    Tags,
} from 'tsoa';
import type {
    Request as ExpressRequest,
    Response as ExpressResponse,
} from 'express';

import { env } from '../../config/env';
import { registerUser, loginUser } from '../../domain/auth/auth.service';
import {
    signAccessToken,
    signRefreshToken,
    verifyAccessToken,
    verifyRefreshToken,
} from '../../domain/auth/token.service';

import { apiError } from '../errors/ApiError';
import {
    toAuthResponseDTO,
    type AuthResponseDTO,
    type RegisterBodyDTO,
    type LoginBodyDTO,
} from '../dto/auth.dto';
import type { ErrorEnvelopeDTO } from '../dto/error.dto';
import type { OkDTO } from '../dto/common.dto';
import { registerSchema, loginSchema } from '../schemas/auth.schemas';
import { revokeToken } from '../../domain/auth/tokenBlacklist.service';

type RefreshBodyDTO = { refreshToken?: string };
type LogoutBodyDTO = { refreshToken?: string };

function wantsTokensInBody(req: ExpressRequest, tokens?: string) {
    const header = String(req.headers['x-client-type'] ?? '').toLowerCase();
    return header === 'mobile' || header === 'bearer' || tokens === 'body';
}

@Route('auth')
@Tags('Auth')
@Response<ErrorEnvelopeDTO>(400, 'Validation error')
@Response<ErrorEnvelopeDTO>(401, 'Unauthorized')
export class AuthController extends Controller {
    /** Register a user, set auth cookies, and optionally return tokens in body for non-browser clients. */
    @Post('register')
    @SuccessResponse(201, 'Created')
    @Example<AuthResponseDTO>({
        user: {
            id: 'uuid',
            email: 'user@example.local',
            displayName: 'User',
            createdAt: '2026-07-03T00:00:00.000Z',
            updatedAt: '2026-07-03T00:00:00.000Z',
            isBanned: false,
            roles: ['user'],
            permissions: ['stations.read'],
        },
    })
    public async register(
        @Body() body: RegisterBodyDTO,
        @Request() req: ExpressRequest,
        @Query() tokens?: 'body',
    ): Promise<AuthResponseDTO> {
        const data = registerSchema.parse(body);
        const result = await registerUser(data);

        const res = this.mustGetRes(req);
        this.setAuthCookies(res, result.token, result.refreshToken);

        this.setStatus(201);
        return toAuthResponseDTO({
            user: result.user,
            ...(wantsTokensInBody(req, tokens)
                ? {
                      accessToken: result.token,
                      refreshToken: result.refreshToken,
                  }
                : {}),
        });
    }

    /** Login, set auth cookies, and optionally return tokens in body for mobile/bearer clients. */
    @Post('login')
    @Response<ErrorEnvelopeDTO>(401, 'Invalid credentials', {
        error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password',
        },
    })
    public async login(
        @Body() body: LoginBodyDTO,
        @Request() req: ExpressRequest,
        @Query() tokens?: 'body',
    ): Promise<AuthResponseDTO> {
        const data = loginSchema.parse(body);
        const result = await loginUser(data);

        const res = this.mustGetRes(req);
        this.setAuthCookies(res, result.token, result.refreshToken);

        return toAuthResponseDTO({
            user: result.user,
            ...(wantsTokensInBody(req, tokens)
                ? {
                      accessToken: result.token,
                      refreshToken: result.refreshToken,
                  }
                : {}),
        });
    }

    /** Rotate refresh token. Token can come from httpOnly cookie or request body. */
    @Post('refresh')
    public async refresh(
        @Request() req: ExpressRequest,
        @Body() body?: RefreshBodyDTO,
        @Query() tokens?: 'body',
    ): Promise<OkDTO & { accessToken?: string; refreshToken?: string }> {
        const refreshToken =
            ((req as any).cookies?.refreshToken as string | undefined) ??
            (typeof body?.refreshToken === 'string'
                ? body.refreshToken
                : undefined);
        if (!refreshToken) {
            throw apiError(401, 'UNAUTHORIZED', 'Missing refresh token');
        }

        let payload;
        try {
            payload = await verifyRefreshToken(refreshToken);
        } catch {
            throw apiError(401, 'UNAUTHORIZED', 'Invalid refresh token');
        }

        await revokeToken({
            kind: 'refresh',
            jti: payload.jti,
            exp: payload.exp,
        });

        const newAccess = signAccessToken({ sub: payload.sub });
        const newRefresh = signRefreshToken({ sub: payload.sub });

        const res = this.mustGetRes(req);
        this.setAuthCookies(res, newAccess, newRefresh);

        return {
            status: 'ok',
            ...(wantsTokensInBody(req, tokens)
                ? { accessToken: newAccess, refreshToken: newRefresh }
                : {}),
        };
    }

    /** Revoke current tokens and clear auth cookies. */
    @Post('logout')
    @Security('cookieAuth')
    public async logout(
        @Request() req: ExpressRequest,
        @Body() body?: LogoutBodyDTO,
    ): Promise<OkDTO> {
        const accessToken = (req as any).cookies?.accessToken as
            | string
            | undefined;
        const refreshToken =
            ((req as any).cookies?.refreshToken as string | undefined) ??
            (typeof body?.refreshToken === 'string'
                ? body.refreshToken
                : undefined);

        if (accessToken) {
            try {
                const p = await verifyAccessToken(accessToken);
                await revokeToken({ kind: 'access', jti: p.jti, exp: p.exp });
            } catch {
                // ignore this
            }
        }

        if (refreshToken) {
            try {
                const p = await verifyRefreshToken(refreshToken);
                await revokeToken({ kind: 'refresh', jti: p.jti, exp: p.exp });
            } catch {}
        }

        const res = this.mustGetRes(req);
        this.clearAuthCookies(res);
        return { status: 'ok' };
    }

    private mustGetRes(req: ExpressRequest): ExpressResponse {
        const res = (req as any).res as ExpressResponse | undefined;
        if (!res) {
            throw apiError(500, 'INTERNAL', 'Response object is not available');
        }
        return res;
    }

    private setAuthCookies(
        res: ExpressResponse,
        accessToken: string,
        refreshToken: string,
    ) {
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

    private clearAuthCookies(res: ExpressResponse) {
        res.cookie('accessToken', '', { path: '/', maxAge: 0 });
        res.cookie('refreshToken', '', { path: '/', maxAge: 0 });
    }
}
