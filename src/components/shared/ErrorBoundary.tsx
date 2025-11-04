// src/components/shared/ErrorBoundary.tsx
import React from "react";

export class ErrorBoundary extends React.Component<{ fallback?: React.ReactNode }, { hasError: boolean }> {
    constructor(props: any) {
        super(props);
        this.state = { hasError: false };
    }
    static getDerivedStateFromError() { return { hasError: true }; }
    componentDidCatch(err: any, info: any) { console.error("Boundary caught:", err, info); }
    render() {
        if (this.state.hasError) return this.props.fallback ?? <div className="p-3 text-sm">Something went wrong.</div>;
        return this.props.children;
    }
}
