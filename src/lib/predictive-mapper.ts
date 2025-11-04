// src/lib/predictive-mapper.ts
import type { Components, Explain, Top5UI } from "./types"; // adjust path if needed

// ---------- helpers ----------
function clamp01(x: number) {
    if (!isFinite(x)) return 0;
    return Math.max(0, Math.min(1, x));
}

function asNumber(v: unknown): number | null {
    if (v == null) return null;
    if (typeof v === "number" && isFinite(v)) return v;
    if (typeof v === "string") {
        const cleaned = v.replace(/[^\d.\-]/g, "");
        if (!cleaned) return null;
        const n = Number(cleaned);
        return isFinite(n) ? n : null;
    }
    return null;
}

function mapComponents(raw?: unknown): Components | undefined {
    if (!raw || typeof raw !== "object") return undefined;
    const out: Components = {};
    (["program", "skill", "gpa", "financial", "geo", "risk"] as const).forEach((k) => {
        const v = asNumber((raw as Record<string, unknown>)[k]);
        if (v == null) return;
        const pct = v >= 0 && v <= 1 ? v * 100 : v; // accept 0..1 or 0..100
        (out as Record<string, number>)[k] = Math.max(0, Math.min(100, Math.round(pct)));
    });
    return Object.keys(out).length ? out : undefined;
}

const ANALYTIC_WEIGHTS: Required<Record<keyof Components, number>> = {
    program: 0.35,
    gpa: 0.20,
    skill: 0.20,
    financial: 0.15,
    geo: 0.05,
    risk: 0.05,
};

function estimateFromComponents(components?: Components): number | null {
    if (!components) return null;
    const keys: (keyof Components)[] = ["program", "skill", "gpa", "financial", "geo", "risk"];
    const vals = keys
        .map((k) => components[k])
        .filter((v): v is number => typeof v === "number" && isFinite(v));
    if (!vals.length) return null;
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length; // 0..100
    return clamp01(avg / 100);
}

function compositeFitFromComponents(components?: Components): number | null {
    if (!components) return null;
    let sum = 0;
    let weightSum = 0;
    (Object.keys(ANALYTIC_WEIGHTS) as (keyof Components)[]).forEach((k) => {
        const w = ANALYTIC_WEIGHTS[k] || 0;
        const v = components[k];
        if (typeof v === "number" && isFinite(v)) {
            sum += w * clamp01(v / 100);
            weightSum += w;
        }
    });
    if (weightSum <= 0) return null;
    return clamp01(sum / weightSum);
}

// ---------- row mapper (type-safe, no [object Object]) ----------
export function rowToUI(raw: unknown): Top5UI {
    const r = (raw ?? {}) as any;

    const components = mapComponents(r?.components);

    // keep raw score for legacy but we don't show it
    const rawScore = asNumber(r?.score);
    let score01 = 0;
    if (rawScore !== null) score01 = rawScore > 1.0001 ? clamp01(rawScore / 100) : clamp01(rawScore);
    if (score01 === 0) {
        const guess = estimateFromComponents(components);
        if (guess !== null) score01 = guess;
    }
    const fit = compositeFitFromComponents(components) ?? score01;

    const explain: Explain | undefined = r?.explain;

    const reasonsFromApi =
        (Array.isArray(r?.why) && r.why) ||
        (Array.isArray(r?.reasons) && r.reasons) ||
        (Array.isArray(explain?.positives) && explain!.positives) ||
        [];
    const safeReasons = reasonsFromApi.map((x: unknown) =>
        typeof x === "string" ? x : String(x)
    );

    // Derive readable lines from meta only if useful
    const meta = r?.meta ?? {};
    const extras: string[] = [];

    const ai = meta?.active_intake as { name?: string; deadline?: string } | undefined;
    if (ai?.name && ai?.deadline) {
        const line = `Right intake window — ${ai.name} deadline: ${ai.deadline}`;
        if (!safeReasons.some((s) => s.includes("Right intake window"))) extras.push(line);
    } else {
        const intake = meta?.intake as { spring?: [string, string]; fall?: [string, string] } | undefined;
        const parts: string[] = [];
        if (Array.isArray(intake?.spring) && intake!.spring[1]) parts.push(`Spring deadline: ${intake!.spring[1]}`);
        if (Array.isArray(intake?.fall) && intake!.fall[1]) parts.push(`Fall deadline: ${intake!.fall[1]}`);
        if (parts.length && !safeReasons.some((s) => s.includes("Right intake window"))) {
            extras.push(`Right intake window — ${parts.join(" • ")}`);
        }
    }

    const fee = meta?.application_fee as { waived?: boolean; amount?: number; raw?: unknown } | undefined;
    if (fee && !safeReasons.some((s) => s.startsWith("Application fee:"))) {
        if (fee.waived === true) {
            extras.push("Application fee: Waived");
        } else if (typeof fee.amount === "number") {
            extras.push(`Application fee: USD ${fee.amount.toFixed(2)}`);
        } else if (fee.raw != null) {
            extras.push(`Application fee: ${String(fee.raw)}`);
        }
    }

    const lenders = meta?.lenders as string[] | undefined;
    if (Array.isArray(lenders) && lenders.length) {
        const line = `Lenders: ${lenders.join(", ")}`;
        if (!safeReasons.some((s) => s.startsWith("Lenders:"))) extras.push(line);
    }

    const yearly = meta?.yearly_fee;
    if (typeof yearly === "number" && yearly > 0) {
        const line = `Cost of attendance (yearly): $${yearly.toFixed(2)}`;
        if (!safeReasons.some((s) => s.startsWith("Cost of attendance"))) extras.push(line);
    }

    const reasons = [...safeReasons, ...extras];

    const link =
        r?.link || r?.links?.program || r?.program_url || r?.web_link || null;

    return {
        rank: r?.rank ?? 0,
        school: r?.school_name || r?.school || "Unknown School",
        program: r?.program_name || r?.program || "Program",
        program_id: r?.program_id ?? null,
        score: score01,
        reasons,
        components,
        explain,
        link,
        _fit: clamp01(fit || 0),
    };
}
