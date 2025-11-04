// src/lib/math.ts
export function clamp01(x: number) {
    if (!isFinite(x)) return 0;
    return Math.max(0, Math.min(1, x));
}
