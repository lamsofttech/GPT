// vite.config.ts
import path from "path";
import { defineConfig, loadEnv, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";

type Values<T> = T[keyof T];

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), "");
    const proxyTarget = env.VITE_PROXY_TARGET || "https://finsapdev.qhtestingserver.com";

    const PATHS = {
        SMART: "/login/main/ken/student-management/school-application/backend/public/smart.php",
        RECO: "/login/main/ken/student-management/school-application/recommend_by_email.php",
        CHECK: "/login/main/ken/student-management/school-application/check_school.php",
        BEST_LENDERS:
            "/login/main/ken/student-management/school-application/backend/public/best_lenders.php",
    } as const;

    const makeRule = (from: string, toPath: Values<typeof PATHS>): ProxyOptions => ({
        target: proxyTarget,
        changeOrigin: true,
        secure: true,
        rewrite: () => toPath,
        configure(proxy) {
            proxy.on("proxyReq", (_proxyReq: any, req: any) => {
                console.log(`[proxy] ${req.method} ${from} -> ${proxyTarget}${toPath}`);
            });
            proxy.on("proxyRes", (res: any, req: any) => {
                console.log(`[proxy] RES ${req.method} ${from} -> ${res.statusCode}`);
            });
            proxy.on("error", (err: any, req: any) => {
                console.error("[proxy error]", req.method, req.url, err?.message);
            });
        },
    });

    return {
        plugins: [react()],
        resolve: {
            alias: { "@": path.resolve(__dirname, "./src") },
        },
        server: {
            host: "localhost",
            port: 5173,
            strictPort: false,
            // If HMR still struggles across networks, uncomment:
            // hmr: { protocol: "ws", host: "localhost", port: 5173 },
            proxy: {
                "/smart": makeRule("/smart", PATHS.SMART),
                "/reco": makeRule("/reco", PATHS.RECO),
                "/check": makeRule("/check", PATHS.CHECK),
                "/api/funding/best-lenders": makeRule("/api/funding/best-lenders", PATHS.BEST_LENDERS),
            },
        },
        preview: { port: 5173 },
    };
});
