import type { UserSelfDTO } from './user.dto';
import { toUserSelfDTO } from './user.dto';

export type RegisterBodyDTO = {
    email?: string;
    username?: string;
    displayName?: string;
    password: string;
};

export type LoginBodyDTO = {
    email?: string;
    username?: string;
    password: string;
};

export type AuthResponseDTO = {
    user: UserSelfDTO;
    accessToken?: string;
    refreshToken?: string;
};

export function toAuthResponseDTO(input: {
    user: any;
    accessToken?: string;
    refreshToken?: string;
}): AuthResponseDTO {
    return {
        user: toUserSelfDTO(input.user),
        ...(input.accessToken ? { accessToken: input.accessToken } : {}),
        ...(input.refreshToken ? { refreshToken: input.refreshToken } : {}),
    };
}
