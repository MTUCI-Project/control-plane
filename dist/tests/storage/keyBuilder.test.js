"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const keyBuilder_1 = require("../../storage/media/keyBuilder");
(0, vitest_1.describe)('storage/media/keyBuilder', () => {
    (0, vitest_1.it)('buildOriginalKey: no ext -> original/<hash>', () => {
        (0, vitest_1.expect)((0, keyBuilder_1.buildOriginalKey)('abc')).toBe('original/abc');
        (0, vitest_1.expect)((0, keyBuilder_1.buildOriginalKey)('abc', '')).toBe('original/abc');
        (0, vitest_1.expect)((0, keyBuilder_1.buildOriginalKey)('abc', undefined)).toBe('original/abc');
    });
    (0, vitest_1.it)('buildOriginalKey: sanitizes ext (alnum only + lower)', () => {
        (0, vitest_1.expect)((0, keyBuilder_1.buildOriginalKey)('h', 'PNG')).toBe('original/h.png');
        (0, vitest_1.expect)((0, keyBuilder_1.buildOriginalKey)('h', '.JpG')).toBe('original/h.jpg');
        (0, vitest_1.expect)((0, keyBuilder_1.buildOriginalKey)('h', 'tar.gz')).toBe('original/h.targz');
        (0, vitest_1.expect)((0, keyBuilder_1.buildOriginalKey)('h', 'w e b p')).toBe('original/h.webp');
        (0, vitest_1.expect)((0, keyBuilder_1.buildOriginalKey)('h', '😈png')).toBe('original/h.png');
        (0, vitest_1.expect)((0, keyBuilder_1.buildOriginalKey)('h', '!!!')).toBe('original/h');
    });
    (0, vitest_1.it)('buildPreviewKey: default ext = webp', () => {
        (0, vitest_1.expect)((0, keyBuilder_1.buildPreviewKey)('abc')).toBe('preview/abc.webp');
    });
    (0, vitest_1.it)('buildPreviewKey: custom ext used as-is', () => {
        (0, vitest_1.expect)((0, keyBuilder_1.buildPreviewKey)('abc', 'png')).toBe('preview/abc.png');
    });
});
