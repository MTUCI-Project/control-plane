"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPrismaKnownError = isPrismaKnownError;
exports.isPrismaValidationError = isPrismaValidationError;
const client_1 = require("@prisma/client");
function isPrismaKnownError(err) {
    return err instanceof client_1.Prisma.PrismaClientKnownRequestError;
}
function isPrismaValidationError(err) {
    return err instanceof client_1.Prisma.PrismaClientValidationError;
}
