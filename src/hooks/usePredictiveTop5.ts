import { useCallback, useState } from "react";
import { fetchTop5ByEmail } from "../lib/api";
import { rowToUI } from "../lib/predictive-mapper";
import type { Top5UI } from "../lib/types";

// keep your earlier “masters first” preference
function isMastersProgram(name: string) {
    return /\b(msc\.?|ms\b|mba\b|meng\b|m\.?eng\b|ma\b|mph\b|mps\b|llm\b|mfin\b|macc\b|mis\b|mpp\b|mpa\b|mse\b|master)\b/i.test(
        name || ""
    );
}

export function usePredictiveTop5() {
    const [items, setItems] = useState<Top5UI[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const run = useCallback(async (email: string, count = 5) => {
        setLoading(true);
        setError(null);
        try {
            const rows = await fetchTop5ByEmail(email, count);
            const mapped: Top5UI[] = rows.map(rowToUI);

            // prefer master's programs; then sort by internal composite fit (_fit) if present,
            // else respect any explicit rank from API; fallback to original order
            const masters = mapped.filter((x) => isMastersProgram(x.program));
            const base = masters.length ? masters : mapped;

            base.sort((a, b) => {
                const af = a._fit ?? -1, bf = b._fit ?? -1;
                if (af !== -1 || bf !== -1) return (bf - af);              // sort by fit desc
                const ar = a.rank || 999, br = b.rank || 999;
                if (ar !== br) return ar - br;                              // else by rank asc
                return 0;                                                   // else keep order
            });

            setItems(base.slice(0, count));
        } catch (e: any) {
            setError(e?.message || String(e));
        } finally {
            setLoading(false);
        }
    }, []);

    const clear = useCallback(() => setItems([]), []);

    return { items, loading, error, run, clear, setItems };
}
