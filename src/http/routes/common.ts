import type { Request, Response, NextFunction, RequestHandler } from 'express';
import multer from 'multer';
import { env } from '../../config/env';
import { expressAuthentication } from '../tsoa/authentication';
import { apiError } from '../errors/ApiError';

export function asyncRoute(
    handler: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
    return (req: Request, res: Response, next: NextFunction) => {
        void handler(req, res, next).catch(next);
    };
}

export function requireAuth(): RequestHandler {
    return (req, _res, next) => {
        void (async () => {
            const principal = await expressAuthentication(req, 'cookieAuth');
            if (!principal?.id) {
                throw apiError(401, 'UNAUTHORIZED', 'Missing auth');
            }
            req.user = principal;
            next();
        })().catch(next);
    };
}

export const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: env.MAX_UPLOAD_BYTES },
});
