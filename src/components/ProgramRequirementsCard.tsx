// C:\Users\ZBOOK\OneDrive\Desktop\GPT\GPT\frontend-react\src\components\ProgramRequirementsCard.tsx
import * as React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { ExternalLink, School, ChevronDown, ChevronUp } from "lucide-react";

type RowOut = {
    program_id: string | number;
    program_name: string;
    school_id: number;
    school_name: string;
    score: number;
    why?: string[];
    links?: { program?: string | null };
    evidence?: {
        intake_window?: {
            preferred_intake?: string | null;
            deadline?: string | null;
            window?: {
                spring?: { start?: string | null; end?: string | null };
                fall?: { start?: string | null; end?: string | null };
            };
        };
        gpa_comparison?: {
            student_gpa?: number | null;
            gpa_required?: number | null;
            meets_requirement?: boolean | null;
        };
        application_fee?: { waived?: boolean; amount?: number | null; raw?: string | null };
        lenders?: { available?: string[] };
        cost_of_attendance?: { currency?: string; amount?: number | null };
    };
    meta?: {
        acceptance?: number;
        entrance_exam?: string;
        isstem?: string;
        type?: string | null;
        setting?: string | null;
        students?: number | null;
        student_faculty_ratio?: string | null;
        program_requirements?: {
            min_gpa?: number | null;
            undergrad_prog_accepted?: string | null;
            technical_skills?: string | null;
            prerequisite_requirements?: string | null;
            source_url?: string | null;
        };
    };
};

function money(n?: number | null, currency = "USD") {
    if (n == null || Number.isNaN(n)) return "—";
    return `${currency} ${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export default function ProgramRequirementsCard({
    data,
    initialOpen = true,
}: {
    data: RowOut;
    /** Start expanded or collapsed */
    initialOpen?: boolean;
}) {
    const [open, setOpen] = React.useState(initialOpen);

    const ev = data.evidence ?? {};
    const req = data.meta?.program_requirements ?? {};

    const appFee = ev.application_fee;
    const appFeePretty = appFee?.waived
        ? "Waived"
        : appFee?.amount != null
            ? money(appFee.amount)
            : appFee?.raw || "—";

    const lenders = ev.lenders?.available ?? [];
    const tuition = money(
        ev.cost_of_attendance?.amount ?? null,
        ev.cost_of_attendance?.currency ?? "USD"
    );

    const intakeLine = (() => {
        const pi = ev.intake_window?.preferred_intake;
        const dl = ev.intake_window?.deadline;
        if (pi && dl) return `Right intake window — ${pi} deadline: ${dl}`;
        const springEnd = ev.intake_window?.window?.spring?.end;
        const fallEnd = ev.intake_window?.window?.fall?.end;
        if (springEnd || fallEnd) {
            const bits: string[] = [];
            if (springEnd) bits.push(`Spring deadline: ${springEnd}`);
            if (fallEnd) bits.push(`Fall deadline: ${fallEnd}`);
            return `Right intake window — ${bits.join(" • ")}`;
        }
        return null;
    })();

    const gpaLine = (() => {
        const s = ev.gpa_comparison?.student_gpa;
        const r = ev.gpa_comparison?.gpa_required;
        const meets = ev.gpa_comparison?.meets_requirement;
        if (s != null || r != null) {
            const suffix = meets == null ? "" : meets ? " (meets)" : " (below)";
            return `GPA: your ${s ?? "—"} vs required ${r ?? "—"}${suffix}`;
        }
        return null;
    })();

    const detailLines = [
        ...(data.why || []),
        ...(intakeLine ? [intakeLine] : []),
        ...(gpaLine ? [gpaLine] : []),
        `Application fee: ${appFeePretty}`,
        `Lenders: ${lenders.length ? lenders.join(", ") : "—"}`,
        `Undergrad background accepted: ${req?.undergrad_prog_accepted || "—"}`,
        `Key skills expected: ${req?.technical_skills || "—"}`,
        `Prerequisites: ${req?.prerequisite_requirements || "—"}`,
        `Cost of attendance: ${tuition}`,
    ].filter(Boolean);

    return (
        <Card className="p-5 rounded-2xl border-slate-200 shadow-sm bg-white/90">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                        <Badge variant="secondary" className="rounded-md">
                            <School className="mr-1 h-3.5 w-3.5" />
                            {data.school_name}
                        </Badge>
                        {data.meta?.isstem && (
                            <Badge className="rounded-md">{String(data.meta.isstem).toUpperCase()}</Badge>
                        )}
                        {data.meta?.entrance_exam && (
                            <Badge className="rounded-md" variant="outline">
                                {data.meta.entrance_exam}
                            </Badge>
                        )}
                    </div>
                    <h3 className="text-lg font-semibold text-slate-900">{data.program_name}</h3>
                    <div className="text-xs text-slate-600 mt-1">
                        Score: <span className="font-semibold text-slate-800">{data.score}</span>
                        {typeof data.meta?.acceptance === "number" && (
                            <>
                                {" "}· Acceptance:{" "}
                                <span className="font-semibold">{Math.round(data.meta.acceptance)}%</span>
                            </>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    {data.links?.program && (
                        <a
                            href={data.links.program}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-700 text-sm hover:underline inline-flex items-center gap-1"
                        >
                            View program <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                    )}

                    {/* BLACKBOX toggle (click to show/hide) */}
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-lg"
                        aria-expanded={open}
                        aria-controls={`blk-${data.program_id}`}
                        onClick={() => setOpen(v => !v)}
                        title="Show/Hide details"
                    >
                        Blackbox {open ? <ChevronUp className="ml-1 h-4 w-4" /> : <ChevronDown className="ml-1 h-4 w-4" />}
                    </Button>
                </div>
            </div>

            <Separator className="my-3" />

            {/* Top Stats Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3 text-sm">
                <div>Type: <span className="font-semibold">{data.meta?.type ?? "—"}</span></div>
                <div>Setting: <span className="font-semibold">{data.meta?.setting ?? "—"}</span></div>
                <div>Students: <span className="font-semibold">{data.meta?.students?.toLocaleString?.() ?? "—"}</span></div>
                <div>Student/Faculty Ratio: <span className="font-semibold">{data.meta?.student_faculty_ratio ?? "—"}</span></div>
            </div>

            {/* COLLAPSIBLE DETAILS */}
            <div
                id={`blk-${data.program_id}`}
                className={`overflow-hidden transition-[max-height,opacity] duration-250 ease-out ${open ? "max-h-[2000px] opacity-100 mt-2" : "max-h-0 opacity-0"}`}
            >
                <div className="space-y-2 text-sm text-slate-900">
                    {detailLines.map((line, i) => (
                        <div key={i}>{line}</div>
                    ))}
                </div>

                {(req?.source_url || data.meta?.program_requirements?.source_url) && (
                    <div className="mt-3 text-xs text-slate-500">
                        Source:{" "}
                        <a
                            href={req?.source_url || data.meta?.program_requirements?.source_url!}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-700 hover:underline break-all"
                        >
                            {req?.source_url || data.meta?.program_requirements?.source_url}
                        </a>
                    </div>
                )}
            </div>
        </Card>
    );
}
