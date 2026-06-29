"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isJwtError = isJwtError;
exports.isTokenExpiredError = isTokenExpiredError;
exports.isNotBeforeError = isNotBeforeError;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
function isJwtError(err) {
    return err instanceof jsonwebtoken_1.default.JsonWebTokenError;
}
function isTokenExpiredError(err) {
    return err instanceof jsonwebtoken_1.default.TokenExpiredError;
}
function isNotBeforeError(err) {
    return err instanceof jsonwebtoken_1.default.NotBeforeError;
}
