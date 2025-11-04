// src/react-jsx-sanitize-runtime.tsx
import * as JSXRuntime from "react/jsx-runtime";

function isPlainObject(obj: any) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
    const proto = Object.getPrototypeOf(obj);
    return proto === Object.prototype || proto === null;
}

function sanitizeStyle(style: any) {
    if (!style) return undefined;
    if (!isPlainObject(style)) return undefined; // reject arrays, CSSStyleDeclaration, class instances
    return style;
}

function sanitizeProps<P extends Record<string, any> | null | undefined>(props: P): P {
    if (!props) return props;
    if ("style" in props) {
        const safe = sanitizeStyle((props as any).style);
        if (safe !== (props as any).style) {
            props = { ...(props as any), style: safe } as P;
        }
    }
    return props;
}

function wrap<T extends (...args: any[]) => any>(fn: T): T {
    return ((type: any, props: any, keyOrMaybe?: any) =>
        fn(type, sanitizeProps(props), keyOrMaybe)) as T;
}

export const jsx = wrap(JSXRuntime.jsx);
export const jsxs = wrap(JSXRuntime.jsxs);
export const jsxDEV = wrap((JSXRuntime as any).jsxDEV ?? JSXRuntime.jsx);
export { Fragment } from "react";
