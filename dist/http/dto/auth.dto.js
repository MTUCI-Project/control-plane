"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toAuthResponseDTO = toAuthResponseDTO;
const user_dto_1 = require("./user.dto");
function toAuthResponseDTO(input) {
    return {
        user: (0, user_dto_1.toUserSelfDTO)(input.user),
        ...(input.accessToken ? { accessToken: input.accessToken } : {}),
        ...(input.refreshToken ? { refreshToken: input.refreshToken } : {}),
    };
}
