// src/ui/safeStyle.ts
import type { CSSProperties } from "react";

export function safeStyle(input: unknown): CSSProperties | undefined {
    if (!input || typeof input !== "object" || Array.isArray(input)) return undefined;
    const proto = Object.getPrototypeOf(input);
    if (proto !== Object.prototype && proto !== null) return undefined; // reject CSSStyleDeclaration, class instances
    return input as CSSProperties;
}
