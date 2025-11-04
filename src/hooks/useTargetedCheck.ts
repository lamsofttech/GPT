import { useState } from "react";
import { checkSchoolProgram, checkSchoolByUrl } from "../lib/api";
import { rowToUI } from "../lib/utils"; // your mapper

export function useTargetedCheck() {
    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState<string | null>(null);
    const [result, setResult] = useState<any | null>(null);

    async function runByNames(email: string, schoolName: string, programName: string) {
        setLoading(true); setErr(null); setResult(null);
        try {
            let res = await checkSchoolProgram(email, schoolName, programName);
            if (res && Array.isArray(res.data)) res = res.data[0] || null;
            if (!res) throw new Error("No matching program found");
            setResult(rowToUI(res));
        } catch (e: any) { setErr(e?.message || String(e)); }
        finally { setLoading(false); }
    }

    async function runByUrl(email: string, url: string) {
        setLoading(true); setErr(null); setResult(null);
        try {
            let res = await checkSchoolByUrl(email, url.trim());
            if (res && Array.isArray(res.data)) res = res.data[0] || null;
            if (!res) throw new Error("No matching program found");
            setResult(rowToUI(res));
        } catch (e: any) { setErr(e?.message || String(e)); }
        finally { setLoading(false); }
    }

    return { loading, err, result, runByNames, runByUrl, clear: () => setResult(null) };
}
