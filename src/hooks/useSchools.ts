// src/hooks/useSchools.ts
import { useEffect, useState, useCallback } from "react";

export type ProgramOpt = { name: string; url?: string | null };
export type SchoolOpt = { id: number; name: string; web_link?: string | null; programs: ProgramOpt[] };

const SCHOOLS_API = "https://internationalscholarsdev.qhtestingserver.com/APIs/universities_api.php";
const CACHE_KEY = "schools_cache_v1";
const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export function useSchools() {
    const [data, setData] = useState<SchoolOpt[]>([]);
    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState<string | null>(null);

    const fetchSchools = useCallback(async (signal: AbortSignal, retryCount = 0) => {
        const now = Date.now();

        // Serve fresh cache if valid
        try {
            const cached = sessionStorage.getItem(CACHE_KEY);
            if (cached) {
                const parsed = JSON.parse(cached);
                if (parsed.timestamp && now - parsed.timestamp < CACHE_TTL_MS) {
                    setData(parsed.data);
                    return; // no network call
                }
            }
        } catch { /* ignore cache errors */ }

        setLoading(true);
        setErr(null);

        try {
            const r = await fetch(SCHOOLS_API, { signal });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const j = await r.json();
            if (!j?.success) throw new Error(j?.message || "Schools API error");

            const rows: SchoolOpt[] = Array.isArray(j.data) ? j.data : [];
            rows.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
            setData(rows);

            sessionStorage.setItem(CACHE_KEY, JSON.stringify({ timestamp: now, data: rows }));
        } catch (e: any) {
            if (e?.name === "AbortError") return;
            if (retryCount < 2) {
                await new Promise((res) => setTimeout(res, 500 * (retryCount + 1)));
                return fetchSchools(signal, retryCount + 1);
            }
            setErr(e?.message || "Failed to load schools");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        fetchSchools(controller.signal);
        return () => controller.abort();
    }, [fetchSchools]);

    const refresh = useCallback(() => {
        sessionStorage.removeItem(CACHE_KEY);
        const controller = new AbortController();
        fetchSchools(controller.signal);
        // No need to keep controller after a one-off call here.
    }, [fetchSchools]);

    return { data, loading, err, refresh };
}
