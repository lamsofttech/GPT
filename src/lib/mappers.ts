// src/lib/mapper.ts
import { compositeFitFromComponents, estimateFromComponents, asNumber, clamp01, mapComponents } from "./utils";
import type { Top5UI } from "./types";

const pickStr = (...cands: any[]) => {
    for (const c of cands) {
        if (c == null) continue;
        const s = String(c).trim();
        if (s) return s;
    }
    return null;
};

export function rowToUI(raw: any): Top5UI {
    const components = mapComponents(raw?.components);

    // score/_fit (unchanged)
    let score01 = 0;
    const rawScore = asNumber(raw?.score);
    if (rawScore !== null) score01 = rawScore > 1.0001 ? clamp01(rawScore / 100) : clamp01(rawScore);
    if (score01 === 0) {
        const guess = estimateFromComponents(components);
        if (guess !== null) score01 = guess;
    }

    // robust school/program/link
    const school =
        pickStr(raw?.school_name, raw?.university_name, raw?.university, raw?.school, raw?.college, raw?.institution) ??
        "Unknown School";
    const program =
        pickStr(raw?.program_name, raw?.programTitle, raw?.program, raw?.course_name, raw?.course) ?? "Program";
    const link = pickStr(raw?.link, raw?.links?.program, raw?.program_url, raw?.web_link, raw?.url) ?? null;

    // normalize explain so UI can rely on these keys
    const exAny = (raw?.explain ?? {}) as any;
    const explain = {
        ...exAny,
        intake_window: pickStr(exAny.intake_window, exAny.intake, exAny.term, exAny.session, exAny.application_window) ?? null,
        deadline: pickStr(
            exAny.deadline,
            exAny.application_deadline,
            exAny.apply_by,
            exAny.due_date,
            exAny.last_date,
            exAny?.admissions?.deadline
        ) ?? null,
        application_fee:
            exAny.application_fee ??
            exAny?.admissions?.application_fee ??
            exAny.apply_fee ??
            exAny?.fees?.application ??
            null,
        lenders: (() => {
            const v =
                exAny.lenders ??
                exAny?.finance?.lenders ??
                exAny?.financial?.lenders ??
                exAny?.loans?.lenders ??
                exAny?.evidence?.lenders ??
                exAny?.links?.lenders ??
                [];
            if (Array.isArray(v)) return v.map((s: any) => String(s)).filter(Boolean);
            if (typeof v === "string") return v.split(/[,\|]/).map((s) => s.trim()).filter(Boolean);
            return [];
        })(),
        finance: {
            ...(exAny.finance || {}),
            yearly_fee: exAny?.finance?.yearly_fee ?? exAny?.cost?.yearly ?? exAny?.tuition_total ?? null,
        },
        gpa: {
            required:
                exAny?.gpa?.required ??
                exAny?.requirements?.gpa ??
                exAny?.min_gpa ??
                exAny?.gpa_required ??
                null,
            yours:
                exAny?.gpa?.yours ??
                exAny?.your_gpa ??
                null,
        },
    };

    const reasonsArr =
        (Array.isArray(raw?.why) && raw.why) ||
        (Array.isArray(raw?.reasons) && raw.reasons) ||
        (Array.isArray(exAny?.positives) && exAny.positives) ||
        [];

    const fit = compositeFitFromComponents(components) ?? score01;

    return {
        rank: raw?.rank ?? 0,
        school,
        program,
        program_id: raw?.program_id ?? null,
        score: score01,
        reasons: reasonsArr,
        components,
        explain,
        link,
        _fit: clamp01(fit || 0),
    };
}
