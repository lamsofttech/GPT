// src/components/ComparativeAI_Wizard.tsx
import React, { useMemo, useState, useEffect, useDeferredValue } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Fuse from "fuse.js";
import {
    ChevronRight,
    ChevronLeft,
    Globe,
    Link2,
    Loader2,
    School,
    Sparkles,
    Trophy,
    Info,
    AlertTriangle,
    CheckCircle2,
    ChevronsUpDown,
    Check,
} from "lucide-react";

/* ⬇️ Use relative imports to ui components (sibling folder) */
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription,
} from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Badge } from "./ui/badge";
import { Progress } from "./ui/progress";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";
import { Separator } from "./ui/separator";
import { Alert, AlertDescription, AlertTitle } from "./ui/alert";
import { ScrollArea } from "./ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "./ui/command";

import {
    Radar,
    RadarChart,
    PolarGrid,
    PolarAngleAxis,
    PolarRadiusAxis,
    ResponsiveContainer,
} from "recharts";
import { checkSchoolProgram, checkSchoolByUrl } from "../lib/api";

/**
 * TYPES — kept identical to your app shapes
 */
export type ProgramOpt = { name: string; url?: string | null };
export type SchoolOpt = {
    id: number;
    name: string;
    web_link?: string | null;
    programs: ProgramOpt[];
};

export type Top5UI = {
    rank: number;
    school: string;
    program: string;
    program_id: string | null;
    score: number; // 0..1 or 0..100
    reasons: string[];
    explain?: { positives?: string[];[k: string]: any } | any;
    link?: string | null;
    _fit?: number | null; // 0..1
    components?: Record<string, number> | undefined;
};

/** Blackbox mode: hide numeric internals */
const BLACKBOX = true;

/* ---------------- Theme (International Scholars) ---------------- */
const ISP = {
    navy: "#1F5B87",
    blue: "#1E86C8",
    green: "#3CA26B",
    accent: "#F39A2E",
    dark: "#2E2E2E",
    white: "#FFFFFF",
};
const ISP_TINT = {
    navy: "#1F5B8715",
    blue: "#1E86C81A",
    green: "#3CA26B1A",
    accent: "#F39A2E33",
};

/** Utils */
function isHttpUrl(s: string) {
    return /^https?:\/\//i.test((s || "").trim());
}
function clamp01(x: number) {
    if (!isFinite(x as number)) return 0;
    return Math.max(0, Math.min(1, x as number));
}
function pct(n: number | null | undefined) {
    return Math.round(clamp01(n ?? 0) * 100);
}

/**
 * Label mapping & normalization
 */
function rowToUI(raw: any): Top5UI {
    const rawScore = typeof raw?.score === "number" ? raw.score : 0;
    const score01 = rawScore > 1.0001 ? clamp01(rawScore / 100) : clamp01(rawScore);
    const link = raw?.link || raw?.links?.program || raw?.program_url || raw?.web_link || null;
    return {
        rank: raw?.rank ?? 0,
        school: raw?.school_name || raw?.school || "Unknown School",
        program: raw?.program_name || raw?.program || "Program",
        program_id: raw?.program_id ?? null,
        score: score01,
        reasons: Array.isArray(raw?.why)
            ? raw.why
            : Array.isArray(raw?.reasons)
                ? raw.reasons
                : [],
        explain: raw?.explain,
        link,
        _fit:
            typeof raw?.components === "object" && raw.components
                ? clamp01(
                    ["program", "skill", "gpa", "financial", "geo", "risk"]
                        .map((k) => {
                            const v = raw.components?.[k];
                            if (typeof v !== "number") return null;
                            return v > 1.0001 ? v / 100 : v;
                        })
                        .filter((v): v is number => typeof v === "number")
                        .reduce((a, b) => a + b, 0) /
                    Math.max(
                        1,
                        ["program", "skill", "gpa", "financial", "geo", "risk"].filter(
                            (k) => typeof raw.components?.[k] === "number"
                        ).length
                    )
                )
                : score01,
        components: raw?.components,
    };
}

/* ============================ Fuzzy Combobox ============================ */
type ComboItem = { value: string; label: string };

function normalize(s: string) {
    return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}
function useDebounced<T>(value: T, ms = 100) {
    const [v, setV] = useState(value);
    useEffect(() => {
        const t = setTimeout(() => setV(value), ms);
        return () => clearTimeout(t);
    }, [value, ms]);
    return v;
}
function highlightLabel(
    label: string,
    ranges?: Array<{ start: number; end: number }>
) {
    if (!ranges || ranges.length === 0) return label;
    const merged: Array<{ start: number; end: number }> = [];
    const sorted = [...ranges].sort((a, b) => a.start - b.start);
    for (const r of sorted) {
        if (!merged.length || r.start > merged[merged.length - 1].end) {
            merged.push({ ...r });
        } else {
            merged[merged.length - 1].end = Math.max(merged[merged.length - 1].end, r.end);
        }
    }
    const out: React.ReactNode[] = [];
    let cursor = 0;
    merged.forEach((r, i) => {
        if (cursor < r.start) out.push(label.slice(cursor, r.start));
        out.push(
            <mark
                key={i}
                className="rounded px-0.5"
                style={{ backgroundColor: ISP_TINT.accent, color: ISP.dark }}
            >
                {label.slice(r.start, r.end + 1)}
            </mark>
        );
        cursor = r.end + 1;
    });
    if (cursor < label.length) out.push(label.slice(cursor));
    return out;
}

function Combobox({
    value,
    onChange,
    items,
    placeholder,
    emptyText,
    disabled,
}: {
    value: string | undefined;
    onChange: (v: string | undefined) => void;
    items: ComboItem[];
    placeholder?: string;
    emptyText?: string;
    disabled?: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const deferred = useDeferredValue(query);
    const debounced = useDebounced(deferred, 120);
    const fuse = useMemo(
        () =>
            new Fuse(items, {
                keys: ["label", "value"],
                includeScore: true,
                includeMatches: true,
                threshold: 0.34,
                ignoreLocation: true,
                minMatchCharLength: 1,
                getFn: (obj, key) => {
                    const raw = (obj as any)[key as any];
                    return typeof raw === "string" ? normalize(raw) : raw;
                },
            }),
        [items]
    );

    const filtered = useMemo(() => {
        if (!debounced.trim()) {
            return items.map((it) => ({ item: it, matches: undefined as any }));
        }
        const q = normalize(debounced);
        return fuse.search(q).map((r) => ({ item: r.item, matches: r.matches }));
    }, [debounced, fuse, items]);

    const current = items.find((i) => i.value === value)?.label;

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={open}
                    className="w-full h-9 justify-between rounded-xl border"
                    style={{ borderColor: `${ISP.navy}55` }}
                    disabled={disabled}
                >
                    <span className={cn("truncate text-sm", !current && "text-muted-foreground")}>
                        {current ?? (placeholder || "Select")}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-60" />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className="p-0 w-[--radix-popover-trigger-width] rounded-xl shadow-lg border"
                style={{ borderColor: ISP.navy }}
            >
                <Command>
                    <CommandInput
                        placeholder="Search…"
                        onValueChange={setQuery}
                        value={query}
                        className="focus-visible:ring-2"
                        style={{ boxShadow: `0 0 0 2px ${ISP.blue}22` }}
                    />
                    <CommandList>
                        {filtered.length === 0 ? (
                            <CommandEmpty>{emptyText || "No results"}</CommandEmpty>
                        ) : (
                            <ScrollArea className="max-h-64">
                                <CommandGroup>
                                    {filtered.map(({ item, matches }) => {
                                        const labelMatch = Array.isArray(matches)
                                            ? matches.find((m) => m.key === "label")
                                            : undefined;
                                        const ranges =
                                            labelMatch?.indices?.map(
                                                ([start, end]: [number, number]) => ({ start, end })
                                            ) || undefined;
                                        return (
                                            <CommandItem
                                                key={item.value}
                                                value={item.label}
                                                onSelect={() => {
                                                    onChange(item.value);
                                                    setOpen(false);
                                                    setQuery("");
                                                }}
                                                className="cursor-pointer rounded-md data-[selected=true]:bg-[#1E86C8]/10 aria-selected:bg-[#1E86C8]/10"
                                            >
                                                <Check
                                                    className={`mr-2 h-4 w-4 ${value === item.value ? "opacity-100" : "opacity-0"}`}
                                                    style={{ color: ISP.green }}
                                                />
                                                <span className="truncate">{highlightLabel(item.label, ranges)}</span>
                                            </CommandItem>
                                        );
                                    })}
                                </CommandGroup>
                            </ScrollArea>
                        )}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
}

/* Small pieces --------------------------------------------------------------*/
function cn(...a: (string | false | null | undefined)[]) {
    return a.filter(Boolean).join(" ");
}
function MetricPill({
    label,
    value,
    icon,
}: {
    label: string;
    value?: string | number;
    icon?: React.ReactNode;
}) {
    return (
        <div
            className="flex items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs sm:text-sm backdrop-blur supports-[backdrop-filter]:bg-background/60"
            style={{ borderColor: `${ISP.navy}44` }}
        >
            {icon}
            <span className="font-medium">{label}</span>
            {value !== undefined && <span className="opacity-70">{value}</span>}
        </div>
    );
}

function ScoreBadge({ v }: { v: number }) {
    const P = pct(v);
    const barBg = `linear-gradient(90deg, ${ISP.navy}, ${ISP.blue} 50%, ${ISP.green})`;
    return (
        <div className="flex items-center gap-3">
            <div className="w-36 h-2 rounded-full relative overflow-hidden" aria-label="Relative strength"
                style={{ backgroundColor: ISP_TINT.navy }}>
                <div
                    className="absolute left-0 top-0 h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${P}%`, background: barBg }}
                />
            </div>
        </div>
    );
}

function ReasonChips({ reasons }: { reasons: string[] }) {
    if (!reasons?.length) return null;
    return (
        <div className="flex flex-wrap gap-2">
            {reasons.slice(0, 6).map((r, i) => (
                <Badge
                    key={i}
                    variant="secondary"
                    className="rounded-xl"
                    style={{ backgroundColor: ISP_TINT.green, color: ISP.dark }}
                >
                    {r}
                </Badge>
            ))}
        </div>
    );
}

function RadarCompare({
    left,
    right,
}: {
    left: Top5UI | null;
    right: Top5UI | null;
}) {
    const keys = ["program", "skill", "gpa", "financial", "geo", "risk"];
    const data = keys.map((k) => ({
        metric: k.toUpperCase(),
        left: clamp01(
            (left?.components?.[k] ?? (left?._fit ?? 0)) > 1
                ? (left?.components?.[k] ?? 0) / 100
                : left?.components?.[k] ?? 0
        ),
        right: clamp01(
            (right?.components?.[k] ?? (right?._fit ?? 0)) > 1
                ? (right?.components?.[k] ?? 0) / 100
                : right?.components?.[k] ?? 0
        ),
    }));

    const any = (left || right) && data.some((d) => d.left || d.right);
    if (!any) return null;

    return (
        <div className="w-full h-64">
            <ResponsiveContainer>
                <RadarChart data={data} margin={{ top: 12, right: 12, bottom: 12, left: 12 }}>
                    <PolarGrid />
                    <PolarAngleAxis dataKey="metric" />
                    <PolarRadiusAxis angle={45} domain={[0, 1]} tick={false} axisLine={false} />
                    <Radar name="Left" dataKey="left" stroke={ISP.blue} fill={ISP.blue} strokeOpacity={0.95} fillOpacity={0.2} />
                    <Radar name="Right" dataKey="right" stroke={ISP.green} fill={ISP.green} strokeOpacity={0.95} fillOpacity={0.2} />
                </RadarChart>
            </ResponsiveContainer>
        </div>
    );
}

/* -------------------- SideInput with Fuzzy Search -------------------- */
type Side = "left" | "right";

function SideInput({
    label,
    value,
    onChange,
    disabled,
    loading,
    schools,
}: {
    label: string;
    value: { schoolId: number | ""; programIdx: number | ""; url: string };
    onChange: (v: { schoolId: number | ""; programIdx: number | ""; url: string }) => void;
    disabled?: boolean;
    loading?: boolean;
    schools: SchoolOpt[];
}) {
    const selectedSchool = useMemo(
        () => schools.find((s) => s.id === value.schoolId),
        [schools, value.schoolId]
    );
    const programs = selectedSchool?.programs || [];

    const schoolItems: ComboItem[] = useMemo(
        () => schools.map((s) => ({ value: String(s.id), label: s.name })),
        [schools]
    );
    const programItems: ComboItem[] = useMemo(
        () => programs.map((p, i) => ({ value: String(i), label: p.name })),
        [programs]
    );

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2">
                <Combobox
                    disabled={disabled || loading}
                    value={value.schoolId === "" ? undefined : String(value.schoolId)}
                    onChange={(v) => onChange({ schoolId: v ? parseInt(v, 10) : "", programIdx: "", url: "" })}
                    items={schoolItems}
                    placeholder={`Select University for ${label}`}
                    emptyText="No university matches"
                />

                <AnimatePresence initial={false}>
                    {value.schoolId !== "" && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                        >
                            <Combobox
                                disabled={disabled || loading || programs.length === 0}
                                value={value.programIdx === "" ? undefined : String(value.programIdx)}
                                onChange={(v) => onChange({ ...value, programIdx: v ? parseInt(v, 10) : "", url: "" })}
                                items={programItems}
                                placeholder={programs.length ? "Select Program" : "No programs available"}
                                emptyText="No program matches"
                            />
                        </motion.div>
                    )}
                </AnimatePresence>

                <div className="flex items-center gap-2 text-xs uppercase opacity-60">
                    <div className="h-px flex-1" style={{ backgroundColor: `${ISP.navy}33` }} /> or <div className="h-px flex-1" style={{ backgroundColor: `${ISP.navy}33` }} />
                </div>

                <div className="flex items-center gap-2">
                    <Input
                        placeholder="Paste program URL (optional)"
                        value={value.url}
                        onChange={(e) => onChange({ schoolId: "", programIdx: "", url: e.target.value })}
                        disabled={disabled || loading}
                        className="h-9"
                        aria-label={`${label}: Program URL`}
                        style={{ borderColor: `${ISP.navy}44` }}
                    />
                    {isHttpUrl(value.url) && (
                        <Button asChild variant="secondary" size="sm" className="rounded-xl"
                            style={{ backgroundColor: ISP_TINT.navy, color: ISP.navy }}>
                            <a href={value.url} target="_blank" rel="noreferrer">
                                <Globe className="mr-1 size-4" />Open
                            </a>
                        </Button>
                    )}
                </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
                <MetricPill
                    label="Input"
                    value={value.url ? "URL" : value.programIdx !== "" ? "Pick" : "—"}
                    icon={<Link2 className="size-3" />}
                />
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon" className="size-8" aria-label="Help">
                                <Info className="size-4" />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>Pick a university & program with search-as-you-type, or paste a program URL. Only one path is required.</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            </div>
        </div>
    );
}

/* ================================ MAIN ================================= */
export default function ComparativeAI_Wizard({
    studentEmail,
    schools,
    schoolsLoading,
    schoolsErr,
}: {
    studentEmail: string;
    schools: SchoolOpt[];
    schoolsLoading: boolean;
    schoolsErr: string | null;
}) {
    // Inputs (left/right)
    const [left, setLeft] = useState<{ schoolId: number | ""; programIdx: number | ""; url: string }>({
        schoolId: "",
        programIdx: "",
        url: "",
    });
    const [right, setRight] = useState<{ schoolId: number | ""; programIdx: number | ""; url: string }>({
        schoolId: "",
        programIdx: "",
        url: "",
    });

    // Results
    const [leftLoading, setLeftLoading] = useState(false);
    const [rightLoading, setRightLoading] = useState(false);
    const [leftErr, setLeftErr] = useState<string | null>(null);
    const [rightErr, setRightErr] = useState<string | null>(null);
    const [leftRes, setLeftRes] = useState<Top5UI | null>(null);
    const [rightRes, setRightRes] = useState<Top5UI | null>(null);

    const leftSelectedSchool = useMemo(() => schools.find((s) => s.id === left.schoolId), [schools, left.schoolId]);
    const rightSelectedSchool = useMemo(() => schools.find((s) => s.id === right.schoolId), [schools, right.schoolId]);

    function activeUrl(v: { schoolId: number | ""; programIdx: number | ""; url: string }, side: Side) {
        const selectedSchool = side === "left" ? leftSelectedSchool : rightSelectedSchool;
        const picked = typeof v.programIdx === "number" && selectedSchool ? selectedSchool.programs[v.programIdx] : undefined;
        if (picked?.url && isHttpUrl(picked.url)) return picked.url;
        if (isHttpUrl(v.url)) return v.url.trim();
        return null;
    }

    async function runSide(side: Side) {
        if (!studentEmail) {
            throw new Error("Missing student email");
        }
        const setLoading = side === "left" ? setLeftLoading : setRightLoading;
        const setErr = side === "left" ? setLeftErr : setRightErr;
        const setRes = side === "left" ? setLeftRes : setRightRes;

        const selectedSchool = side === "left" ? leftSelectedSchool : rightSelectedSchool;
        const v = side === "left" ? left : right;

        const picked = typeof v.programIdx === "number" && selectedSchool ? selectedSchool.programs[v.programIdx] : undefined;
        const url = activeUrl(v, side);

        setErr(null);
        setRes(null);
        setLoading(true);
        try {
            let raw: any = null;
            if (selectedSchool && picked) {
                raw = await checkSchoolProgram(studentEmail, selectedSchool.name, picked.name);
            } else if (url) {
                raw = await checkSchoolByUrl(studentEmail, url);
            } else {
                throw new Error("Pick a university & program, or paste a program URL.");
            }
            if (raw && typeof raw === "object" && Array.isArray(raw.data)) raw = raw.data[0] || null;
            if (!raw) throw new Error("No matching program found for the chosen input.");
            setRes(rowToUI(raw));
        } catch (e: any) {
            setErr(e?.message || String(e));
        } finally {
            setLoading(false);
        }
    }

    const leftFit = clamp01(leftRes?._fit ?? leftRes?.score ?? 0);
    const rightFit = clamp01(rightRes?._fit ?? rightRes?.score ?? 0);
    const winner = (() => {
        if (!leftRes && !rightRes) return null;
        if (leftFit === rightFit) return "Tie";
        return leftFit > rightFit ? "Left" : "Right";
    })();

    // Wizard state
    const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

    const canNextFrom1 = left.url || left.programIdx !== "";
    const canNextFrom2 = right.url || right.programIdx !== "";
    const canNextFrom3 = !leftLoading && !rightLoading && (leftRes || rightRes);

    function goNext() {
        setStep((s) => (s < 4 ? ((s + 1) as any) : s));
    }
    function goBack() {
        setStep((s) => (s > 1 ? ((s - 1) as any) : s));
    }

    return (
        <div className="grid gap-4">
            {/* Header row */}
            <Card className="border-0 shadow-none bg-transparent">
                <CardContent className="px-0">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <Badge
                                variant="outline"
                                className="rounded-xl border"
                                style={{ borderColor: ISP.navy, color: ISP.navy, backgroundColor: ISP_TINT.navy }}
                            >
                                <Sparkles className="mr-1 size-3" /> Comparative Engine
                            </Badge>
                            <span className="text-sm opacity-70"></span>
                        </div>

                        <div className="flex items-center gap-3 w-full sm:w-auto">
                            <div className="min-w-40 w-full sm:w-64">
                                <Progress value={(step / 4) * 100} className="h-2"
                                    style={{ backgroundColor: ISP_TINT.navy }} />
                            </div>
                            <span className="text-xs tabular-nums">Step {step} / 4</span>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Wizard body */}
            <Card className="supports-[backdrop-filter]:bg-background/70 backdrop-blur rounded-2xl shadow-md border"
                style={{ borderColor: `${ISP.navy}40` }}>
                <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                        {step === 1 && (<><Sparkles className="size-4" /> Select LEFT program</>)}
                        {step === 2 && (<><Sparkles className="size-4" /> Select RIGHT program</>)}
                        {step === 3 && (<><Sparkles className="size-4" /> Run analysis</>)}
                        {step === 4 && (<><Trophy className="size-4" /> Compare results</>)}
                    </CardTitle>
                    <CardDescription className="text-xs sm:text-sm">
                        {step === 1 && "Pick a university & program or paste a URL for the LEFT side."}
                        {step === 2 && "Pick a university & program or paste a URL for the RIGHT side."}
                        {step === 3 && "Analyze the chosen programs. You can analyze one or both."}
                        {step === 4 && "View the winner, top reasons, and component radar (blackbox view)."}
                    </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                    {/* STEP 1 */}
                    <AnimatePresence initial={false} mode="wait">
                        {step === 1 && (
                            <motion.div key="step1" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                                <SideInput label="Left" value={left} onChange={setLeft} disabled={schoolsLoading || !!schoolsErr} schools={schools} />
                                {leftErr && (
                                    <Alert variant="destructive" className="mt-3">
                                        <AlertTriangle className="h-4 w-4" />
                                        <AlertTitle>Left analysis error</AlertTitle>
                                        <AlertDescription>{leftErr}</AlertDescription>
                                    </Alert>
                                )}
                                <div className="flex items-center justify-between mt-4">
                                    <Button variant="ghost" size="sm" disabled>
                                        <ChevronLeft className="mr-1 size-4" /> Back
                                    </Button>
                                    <Button size="sm" onClick={goNext} disabled={!canNextFrom1}
                                        className="rounded-xl text-white"
                                        style={{ background: `linear-gradient(90deg, ${ISP.navy}, ${ISP.blue})` }}>
                                        Next <ChevronRight className="ml-1 size-4" />
                                    </Button>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* STEP 2 */}
                    <AnimatePresence initial={false} mode="wait">
                        {step === 2 && (
                            <motion.div key="step2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                                <SideInput label="Right" value={right} onChange={setRight} disabled={schoolsLoading || !!schoolsErr} schools={schools} />
                                {rightErr && (
                                    <Alert variant="destructive" className="mt-3">
                                        <AlertTriangle className="h-4 w-4" />
                                        <AlertTitle>Right analysis error</AlertTitle>
                                        <AlertDescription>{rightErr}</AlertDescription>
                                    </Alert>
                                )}
                                <div className="flex items-center justify-between mt-4">
                                    <Button variant="ghost" size="sm" onClick={goBack}>
                                        <ChevronLeft className="mr-1 size-4" /> Back
                                    </Button>
                                    <Button size="sm" onClick={goNext} disabled={!canNextFrom2}
                                        className="rounded-xl text-white"
                                        style={{ background: `linear-gradient(90deg, ${ISP.navy}, ${ISP.blue})` }}>
                                        Next <ChevronRight className="ml-1 size-4" />
                                    </Button>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* STEP 3: ANALYZE */}
                    <AnimatePresence initial={false} mode="wait">
                        {step === 3 && (
                            <motion.div key="step3" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <Card className="bg-muted/30 border" style={{ borderColor: `${ISP.navy}33` }}>
                                        <CardHeader className="pb-2">
                                            <CardTitle className="text-sm">Left</CardTitle>
                                        </CardHeader>
                                        <CardContent className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <MetricPill label="Input" value={left.url ? "URL" : left.programIdx !== "" ? "Pick" : "—"} icon={<Link2 className="size-3" />} />
                                                <Button
                                                    size="sm"
                                                    onClick={() => runSide("left")}
                                                    disabled={leftLoading || (!left.url && left.programIdx === "")}
                                                    className="rounded-xl text-white"
                                                    style={{ background: `linear-gradient(90deg, ${ISP.navy}, ${ISP.blue})` }}
                                                >
                                                    {leftLoading ? (
                                                        <>
                                                            <Loader2 className="mr-2 size-4 animate-spin" /> Analyzing…
                                                        </>
                                                    ) : (
                                                        <>
                                                            Analyze <ChevronRight className="ml-1 size-4" />
                                                        </>
                                                    )}
                                                </Button>
                                            </div>
                                            <AnimatePresence mode="wait">
                                                {leftErr && (
                                                    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
                                                        <Alert variant="destructive">
                                                            <AlertTriangle className="h-4 w-4" />
                                                            <AlertTitle>Analysis failed</AlertTitle>
                                                            <AlertDescription>{leftErr}</AlertDescription>
                                                        </Alert>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                            <AnimatePresence mode="wait">
                                                {leftRes && (
                                                    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}>
                                                        <div className="flex items-start justify-between gap-3">
                                                            <div>
                                                                <div className="text-sm font-semibold leading-tight">{leftRes.school}</div>
                                                                <div className="text-[13px] opacity-70">{leftRes.program}</div>
                                                            </div>
                                                            <ScoreBadge v={leftRes._fit ?? leftRes.score ?? 0} />
                                                        </div>
                                                        <div className="mt-2">
                                                            <ReasonChips reasons={(leftRes.explain?.positives ?? leftRes.reasons) as string[]} />
                                                        </div>
                                                        {leftRes.link && (
                                                            <Button asChild variant="link" size="sm" className="px-0 mt-1">
                                                                <a href={leftRes.link} target="_blank" rel="noreferrer" className="inline-flex items-center">
                                                                    Program page <ChevronRight className="ml-1 size-4" />
                                                                </a>
                                                            </Button>
                                                        )}
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </CardContent>
                                    </Card>

                                    <Card className="bg-muted/30 border" style={{ borderColor: `${ISP.navy}33` }}>
                                        <CardHeader className="pb-2">
                                            <CardTitle className="text-sm">Right</CardTitle>
                                        </CardHeader>
                                        <CardContent className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <MetricPill label="Input" value={right.url ? "URL" : right.programIdx !== "" ? "Pick" : "—"} icon={<Link2 className="size-3" />} />
                                                <Button
                                                    size="sm"
                                                    onClick={() => runSide("right")}
                                                    disabled={rightLoading || (!right.url && right.programIdx === "")}
                                                    className="rounded-xl text-white"
                                                    style={{ background: `linear-gradient(90deg, ${ISP.navy}, ${ISP.blue})` }}
                                                >
                                                    {rightLoading ? (
                                                        <>
                                                            <Loader2 className="mr-2 size-4 animate-spin" /> Analyzing…
                                                        </>
                                                    ) : (
                                                        <>
                                                            Analyze <ChevronRight className="ml-1 size-4" />
                                                        </>
                                                    )}
                                                </Button>
                                            </div>
                                            <AnimatePresence mode="wait">
                                                {rightErr && (
                                                    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
                                                        <Alert variant="destructive">
                                                            <AlertTriangle className="h-4 w-4" />
                                                            <AlertTitle>Analysis failed</AlertTitle>
                                                            <AlertDescription>{rightErr}</AlertDescription>
                                                        </Alert>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                            <AnimatePresence mode="wait">
                                                {rightRes && (
                                                    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}>
                                                        <div className="flex items-start justify-between gap-3">
                                                            <div>
                                                                <div className="text-sm font-semibold leading-tight">{rightRes.school}</div>
                                                                <div className="text-[13px] opacity-70">{rightRes.program}</div>
                                                            </div>
                                                            <ScoreBadge v={rightRes._fit ?? rightRes.score ?? 0} />
                                                        </div>
                                                        <div className="mt-2">
                                                            <ReasonChips reasons={(rightRes.explain?.positives ?? rightRes.reasons) as string[]} />
                                                        </div>
                                                        {rightRes.link && (
                                                            <Button asChild variant="link" size="sm" className="px-0 mt-1">
                                                                <a href={rightRes.link} target="_blank" rel="noreferrer" className="inline-flex items-center">
                                                                    Program page <ChevronRight className="ml-1 size-4" />
                                                                </a>
                                                            </Button>
                                                        )}
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </CardContent>
                                    </Card>
                                </div>

                                <div className="flex items-center justify-between mt-4">
                                    <Button variant="ghost" size="sm" onClick={goBack}>
                                        <ChevronLeft className="mr-1 size-4" /> Back
                                    </Button>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            onClick={async () => {
                                                await Promise.all([runSide("left"), runSide("right")]);
                                            }}
                                            disabled={leftLoading || rightLoading}
                                            className="rounded-xl"
                                            style={{ backgroundColor: ISP_TINT.navy, color: ISP.navy }}
                                        >
                                            Analyze both
                                        </Button>
                                        <Button size="sm" onClick={goNext} disabled={!canNextFrom3}
                                            className="rounded-xl text-white"
                                            style={{ background: `linear-gradient(90deg, ${ISP.navy}, ${ISP.blue})` }}>
                                            Next <ChevronRight className="ml-1 size-4" />
                                        </Button>
                                    </div>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* STEP 4: COMPARISON */}
                    <AnimatePresence initial={false} mode="wait">
                        {step === 4 && (
                            <motion.div key="step4" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                                {leftRes || rightRes ? (
                                    <div className="grid gap-4">
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                                            <div className="flex items-center gap-3">
                                                <Badge variant="outline" className="rounded-xl border"
                                                    style={{ borderColor: ISP.navy, color: ISP.navy }}>
                                                    Left
                                                </Badge>
                                                <ScoreBadge v={leftFit} />
                                                {leftRes && (
                                                    <CheckCircle2
                                                        className={`size-4 ${leftFit >= rightFit ? "" : "opacity-30"}`}
                                                        style={{ color: leftFit >= rightFit ? ISP.green : undefined }}
                                                        aria-label={leftFit >= rightFit ? "Winner" : "Not winner"}
                                                    />
                                                )}
                                            </div>
                                            <div className="text-center text-xs opacity-60">vs</div>
                                            <div className="flex items-center gap-3 md:justify-end">
                                                <ScoreBadge v={rightFit} />
                                                <Badge variant="outline" className="rounded-xl border"
                                                    style={{ borderColor: ISP.navy, color: ISP.navy }}>
                                                    Right
                                                </Badge>
                                                {rightRes && (
                                                    <CheckCircle2
                                                        className={`size-4 ${rightFit >= leftFit ? "" : "opacity-30"}`}
                                                        style={{ color: rightFit >= leftFit ? ISP.green : undefined }}
                                                        aria-label={rightFit >= leftFit ? "Winner" : "Not winner"}
                                                    />
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <span className="text-sm">Best overall:</span>
                                            <motion.span
                                                key={winner ?? "none"}
                                                initial={{ opacity: 0, y: -6 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                exit={{ opacity: 0, y: 6 }}
                                                className="rounded-xl border px-2 py-0.5 text-sm"
                                                style={{ borderColor: `${ISP.navy}55` }}
                                            >
                                                {winner ?? "—"}
                                            </motion.span>
                                        </div>

                                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                            <Card className="bg-muted/30 border" style={{ borderColor: `${ISP.navy}33` }}>
                                                <CardHeader className="py-3">
                                                    <CardTitle className="text-sm">Top reasons — Left</CardTitle>
                                                </CardHeader>
                                                <CardContent className="pt-0">
                                                    {leftRes ? (
                                                        <ReasonChips reasons={(leftRes.explain?.positives ?? leftRes.reasons) as string[]} />
                                                    ) : (
                                                        <div className="text-sm opacity-60">No data.</div>
                                                    )}
                                                </CardContent>
                                            </Card>

                                            <Card className="bg-muted/30 border" style={{ borderColor: `${ISP.navy}33` }}>
                                                <CardHeader className="py-3">
                                                    <CardTitle className="text-sm">Top reasons — Right</CardTitle>
                                                </CardHeader>
                                                <CardContent className="pt-0">
                                                    {rightRes ? (
                                                        <ReasonChips reasons={(rightRes.explain?.positives ?? rightRes.reasons) as string[]} />
                                                    ) : (
                                                        <div className="text-sm opacity-60">No data.</div>
                                                    )}
                                                </CardContent>
                                            </Card>
                                        </div>

                                        <RadarCompare left={leftRes} right={rightRes} />

                                        {(leftRes?.link || rightRes?.link) && (
                                            <div className="flex flex-wrap items-center gap-3">
                                                {leftRes?.link && (
                                                    <Button asChild variant="outline" size="sm" className="rounded-xl border"
                                                        style={{ borderColor: ISP.navy, color: ISP.navy }}>
                                                        <a href={leftRes.link} target="_blank" rel="noreferrer">
                                                            Left program page ↗
                                                        </a>
                                                    </Button>
                                                )}
                                                {rightRes?.link && (
                                                    <Button asChild variant="outline" size="sm" className="rounded-xl border"
                                                        style={{ borderColor: ISP.navy, color: ISP.navy }}>
                                                        <a href={rightRes.link} target="_blank" rel="noreferrer">
                                                            Right program page ↗
                                                        </a>
                                                    </Button>
                                                )}
                                            </div>
                                        )}

                                        <Separator style={{ backgroundColor: `${ISP.navy}22` }} />

                                        <div className="flex items-center justify-between">
                                            <Button variant="ghost" size="sm" onClick={() => setStep(3)}>
                                                <ChevronLeft className="mr-1 size-4" /> Back to analysis
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => {
                                                    setLeftRes(null);
                                                    setRightRes(null);
                                                    setLeftErr(null);
                                                    setRightErr(null);
                                                    setStep(3);
                                                }}
                                            >
                                                Run again
                                            </Button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="text-sm opacity-70">No analysis yet. Go back and analyze at least one side.</div>
                                )}
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* ROOT-LEVEL LOADING/ERRORS */}
                    {schoolsErr && (
                        <Alert variant="destructive">
                            <AlertTriangle className="h-4 w-4" />
                            <AlertTitle>Failed to load universities</AlertTitle>
                            <AlertDescription>{schoolsErr}</AlertDescription>
                        </Alert>
                    )}
                    {schoolsLoading && (
                        <Alert>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <AlertTitle>Loading data…</AlertTitle>
                            <AlertDescription className="text-sm">Fetching universities and programs.</AlertDescription>
                        </Alert>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
