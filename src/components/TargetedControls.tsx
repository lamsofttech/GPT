// src/components/TargetedControls.tsx
import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import Fuse from "fuse.js";

/* shadcn-ui */
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "./ui/tooltip";
import { Badge } from "./ui/badge";
import { Separator } from "./ui/separator";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "./ui/command";
import { ScrollArea } from "./ui/scroll-area";
import { Skeleton } from "./ui/skeleton";

/* icons */
import {
    ExternalLink,
    Sparkles,
    Eraser,
    School,
    Link as LinkIcon,
    GraduationCap,
    AlertCircle,
    ChevronsUpDown,
    Check,
} from "lucide-react";

/* utils */
import { cn } from "@/lib/utils";

/* ================== Local ErrorBoundary (no external dep) ================== */
type ErrorBoundaryProps = {
    fallback: React.ReactNode;
    children: React.ReactNode;
    onError?: (error: Error, info: { componentStack: string }) => void;
};
type ErrorBoundaryState = { hasError: boolean };

class ErrorBoundary extends React.Component<
    ErrorBoundaryProps,
    ErrorBoundaryState
> {
    state: ErrorBoundaryState = { hasError: false };
    static getDerivedStateFromError() {
        return { hasError: true };
    }
    componentDidCatch(error: Error, info: React.ErrorInfo) {
        this.props.onError?.(error, { componentStack: info.componentStack });
    }
    render() {
        return this.state.hasError ? this.props.fallback : this.props.children;
    }
}
/* ========================================================================== */

/* ---------------- Theme (International Scholars palette) ---------------- */
const ISP_COLORS = {
    navy: "#1F5B87",
    blue: "#1E86C8",
    green: "#3CA26B",
    accent: "#F39A2E",
    dark: "#2E2E2E",
    white: "#FFFFFF",
};
// Semi-transparent helpers
const ISP_ACCENT_BG = "#F39A2E33"; // accent with ~20% opacity
const ISP_NAVY_BG = "#1F5B8715";   // navy with ~8% opacity

/* ---------------- Types ---------------- */
export type ProgramOpt = { name: string; url?: string | null };
export type SchoolOpt = { id: number; name: string; programs?: ProgramOpt[] };

export type Props = {
    schools?: SchoolOpt[]; // may be undefined while loading
    schoolsLoading: boolean;
    schoolsErr: string | null;
    analyzing: boolean;

    selectedSchoolId: number | "";
    onSelectSchoolId: (v: number | "") => void;

    selectedProgramIdx: number | "";
    onSelectProgramIdx: (v: number | "") => void;

    url: string;
    onUrlChange: (s: string) => void;

    onRun: () => void;
    onClear: () => void;

    activeProgramUrl?: string | null;

    /** Optional: whitelist of allowed hostnames to prevent unsupported-host actions */
    allowedHosts?: string[];
    /** Optional: notify when host validation blocks an action */
    onHostBlocked?: (host: string) => void;
};

/* ---------------- Helpers ---------------- */
function safeIsValidHttpUrl(s: string): boolean {
    const v = (s || "").trim();
    if (!v) return false;
    try {
        const u = new URL(v);
        return u.protocol === "http:" || u.protocol === "https:";
    } catch {
        return false;
    }
}
function getHost(s: string): string | null {
    try {
        const u = new URL((s || "").trim());
        return u.hostname || null;
    } catch {
        return null;
    }
}
function isHostAllowed(url: string, allowed?: string[] | undefined): boolean {
    if (!allowed || allowed.length === 0) return true;
    const host = getHost(url);
    if (!host) return false;
    const set = new Set(allowed.map((h) => h.trim().toLowerCase()).filter(Boolean));
    if (set.has(host.toLowerCase())) return true;
    for (const h of set) {
        if (host.toLowerCase() === h) return true;
        if (host.toLowerCase().endsWith("." + h)) return true;
    }
    return false;
}
/** Coerce any incoming schools list into a safe array */
function coerceSchools(schools: unknown): SchoolOpt[] {
    if (!Array.isArray(schools)) return [];
    return schools
        .map((s: any) => ({
            id: typeof s?.id === "number" ? s.id : Number(s?.id ?? NaN),
            name: typeof s?.name === "string" ? s.name : "",
            programs: Array.isArray(s?.programs)
                ? s.programs
                    .map((p: any) => ({
                        name: typeof p?.name === "string" ? p.name : "",
                        url: typeof p?.url === "string" ? p.url : null,
                    }))
                    .filter((p: ProgramOpt) => p.name.trim().length > 0)
                : [],
        }))
        .filter((s) => Number.isFinite(s.id) && s.name.trim().length > 0);
}

/* ---------------- Reusable Combobox (Fuse.js fuzzy search) ---------------- */
type ComboItem = { value: string; label: string };

function normalize(s: string) {
    // Case/diacritics-insensitive comparisons
    return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function highlightLabel(
    label: string,
    ranges?: Array<{ start: number; end: number }>
) {
    if (!ranges || ranges.length === 0) return label;
    // Merge overlapping ranges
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
                style={{
                    backgroundColor: ISP_ACCENT_BG,
                    color: ISP_COLORS.dark,
                }}
            >
                {label.slice(r.start, r.end + 1)}
            </mark>
        );
        cursor = r.end + 1;
    });
    if (cursor < label.length) out.push(label.slice(cursor));
    return out;
}

function useDebounced<T>(value: T, ms = 120) {
    const [v, setV] = useState(value);
    useEffect(() => {
        const t = setTimeout(() => setV(value), ms);
        return () => clearTimeout(t);
    }, [value, ms]);
    return v;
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
    const deferredQuery = useDeferredValue(query);
    const debouncedQuery = useDebounced(deferredQuery, 120);

    // Build Fuse index when items change
    const fuse = useMemo(() => {
        return new Fuse(items, {
            keys: ["label", "value"],
            includeScore: true,
            includeMatches: true,
            threshold: 0.34, // good balance of precision vs recall
            ignoreLocation: true,
            minMatchCharLength: 1,
            getFn: (obj, path) => {
                const raw = (obj as any)[path as any];
                return typeof raw === "string" ? normalize(raw) : raw;
            },
        });
    }, [items]);

    const filtered = useMemo(() => {
        if (!debouncedQuery.trim()) {
            // No query: original order
            return items.map((it) => ({ item: it, matches: undefined as any }));
        }
        const q = normalize(debouncedQuery);
        return fuse.search(q).map((r) => ({ item: r.item, matches: r.matches }));
    }, [debouncedQuery, fuse, items]);

    const label = items.find((i) => i.value === value)?.label;

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={open}
                    className={cn(
                        "w-full h-11 justify-between rounded-xl border",
                        "bg-background/70 backdrop-blur supports-[backdrop-filter]:bg-background/70",
                        "hover:shadow-sm transition-[box-shadow,transform] active:scale-[0.99]",
                        "min-w-0",
                        // brand border
                        "border-[#1F5B87]/30",
                        disabled && "opacity-60 cursor-not-allowed"
                    )}
                    disabled={disabled}
                >
                    <span
                        className={cn("truncate text-sm", !label && "text-muted-foreground")}
                    >
                        {label ?? (placeholder || "Select")}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>

            <PopoverContent
                className="p-0 w-[--radix-popover-trigger-width] rounded-xl shadow-lg border"
                align="start"
                // brand border
                style={{ borderColor: ISP_COLORS.navy }}
            >
                {/* We control results ourselves (no Command.filter prop) */}
                <Command>
                    <CommandInput
                        placeholder="Search…"
                        onValueChange={setQuery}
                        value={query}
                        className={cn(
                            "focus-visible:ring-2",
                            "focus-visible:ring-[#1E86C8]"
                        )}
                    />
                    <CommandList>
                        {filtered.length === 0 ? (
                            <CommandEmpty>{emptyText || "No results"}</CommandEmpty>
                        ) : (
                            <ScrollArea className="max-h-64">
                                <CommandGroup>
                                    {filtered.map(({ item, matches }) => {
                                        // Extract highlight ranges for 'label'
                                        const labelMatch = Array.isArray(matches)
                                            ? matches.find((m) => m.key === "label")
                                            : undefined;
                                        const ranges =
                                            labelMatch && labelMatch.indices
                                                ? labelMatch.indices.map(
                                                    ([start, end]: [number, number]) => ({ start, end })
                                                )
                                                : undefined;

                                        return (
                                            <CommandItem
                                                key={item.value}
                                                value={item.label}
                                                onSelect={() => {
                                                    onChange(item.value);
                                                    setOpen(false);
                                                    setQuery("");
                                                }}
                                                className={cn(
                                                    "cursor-pointer rounded-md",
                                                    // subtle brand hover/selected tints
                                                    "data-[selected=true]:bg-[#1E86C8]/10",
                                                    "data-[selected=true]:text-foreground",
                                                    "aria-selected:bg-[#1E86C8]/10"
                                                )}
                                            >
                                                <Check
                                                    className={cn(
                                                        "mr-2 h-4 w-4",
                                                        value === item.value ? "opacity-100" : "opacity-0",
                                                        "text-[#3CA26B]"
                                                    )}
                                                />
                                                <span className="truncate">
                                                    {highlightLabel(item.label, ranges)}
                                                </span>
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

/* ---------------- Main ---------------- */
function TargetedControlsInner(props: Props) {
    const {
        schools,
        schoolsLoading,
        schoolsErr,
        analyzing,
        selectedSchoolId,
        onSelectSchoolId,
        selectedProgramIdx,
        onSelectProgramIdx,
        url,
        onUrlChange,
        onRun,
        onClear,
        activeProgramUrl,
        allowedHosts,
        onHostBlocked,
    } = props;

    // Defensive coercion & lookups
    const list = useMemo(() => coerceSchools(schools), [schools]);

    const selectedSchool = useMemo(() => {
        if (selectedSchoolId === "" || !Number.isFinite(Number(selectedSchoolId)))
            return undefined;
        const idNum = Number(selectedSchoolId);
        return list.find((s) => Number(s.id) === idNum);
    }, [list, selectedSchoolId]);

    const programs = useMemo<ProgramOpt[]>(
        () =>
            Array.isArray(selectedSchool?.programs) ? selectedSchool!.programs! : [],
        [selectedSchool]
    );

    const urlTrim = (url || "").trim();
    const urlLooksWrong = urlTrim.length > 0 && !safeIsValidHttpUrl(urlTrim);

    const canRunBase = !!(
        selectedSchool || (!urlLooksWrong && safeIsValidHttpUrl(urlTrim))
    );
    const canRun = canRunBase && (!urlTrim || isHostAllowed(urlTrim, allowedHosts));

    const hostBlocked =
        !!urlTrim &&
        safeIsValidHttpUrl(urlTrim) &&
        allowedHosts &&
        allowedHosts.length > 0 &&
        !isHostAllowed(urlTrim, allowedHosts);

    const browseUrl = (activeProgramUrl || "").trim();
    const browseBlocked =
        !!browseUrl &&
        safeIsValidHttpUrl(browseUrl) &&
        allowedHosts &&
        allowedHosts.length > 0 &&
        !isHostAllowed(browseUrl, allowedHosts);

    if (hostBlocked && onHostBlocked) onHostBlocked(getHost(urlTrim) || "(unknown)");
    if (browseBlocked && onHostBlocked) onHostBlocked(getHost(browseUrl) || "(unknown)");

    return (
        <TooltipProvider>
            <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                // expose CSS variables for easy theming
                style={
                    {
                        // @ts-ignore CSS vars
                        "--isp-navy": ISP_COLORS.navy,
                        "--isp-blue": ISP_COLORS.blue,
                        "--isp-green": ISP_COLORS.green,
                        "--isp-accent": ISP_COLORS.accent,
                        "--isp-dark": ISP_COLORS.dark,
                    } as React.CSSProperties
                }
            >
                <Card className="w-full border border-muted/40 shadow-sm supports-[backdrop-filter]:bg-background/70 backdrop-blur rounded-2xl">
                    <CardHeader className="pb-3">
                        <div className="flex items-center justify-between gap-3">
                            <CardTitle className="flex items-center gap-2 text-lg min-w-0 truncate">
                                <span
                                    className="inline-flex size-7 items-center justify-center rounded-xl text-white"
                                    style={{
                                        background: `linear-gradient(135deg, ${ISP_COLORS.navy}, ${ISP_COLORS.blue})`,
                                    }}
                                >
                                    <Sparkles className="h-4 w-4" />
                                </span>
                                <span className="truncate">AI Targeted Analysis</span>
                            </CardTitle>

                            {/* Status badges */}
                            <div className="flex items-center gap-2 shrink-0">
                                {analyzing && (
                                    <Badge
                                        className="h-6 whitespace-nowrap rounded-lg"
                                        style={{ backgroundColor: ISP_NAVY_BG, color: ISP_COLORS.navy }}
                                    >
                                        Analyzing…
                                    </Badge>
                                )}
                                {schoolsLoading && (
                                    <Badge
                                        variant="outline"
                                        className="h-6 whitespace-nowrap rounded-lg border"
                                        style={{ borderColor: ISP_COLORS.navy, color: ISP_COLORS.navy }}
                                    >
                                        Loading universities…
                                    </Badge>
                                )}
                                {schoolsErr && (
                                    <Badge
                                        variant="destructive"
                                        className="flex items-center gap-1 h-6 whitespace-nowrap rounded-lg"
                                        title={schoolsErr}
                                    >
                                        <AlertCircle className="h-3.5 w-3.5" /> Error
                                    </Badge>
                                )}
                                {hostBlocked && (
                                    <Badge
                                        variant="destructive"
                                        className="flex items-center gap-1 h-6 whitespace-nowrap rounded-lg"
                                        title="The pasted URL host is not in the allowed whitelist"
                                    >
                                        <AlertCircle className="h-3.5 w-3.5" />
                                        Host blocked
                                    </Badge>
                                )}
                            </div>
                        </div>
                    </CardHeader>

                    <Separator />

                    <CardContent className="pt-4">
                        {/* Responsive grid layout */}
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3">
                            {/* University */}
                            <div className="xl:col-span-3 min-w-0">
                                <label className="mb-1 block text-sm font-medium text-muted-foreground flex items-center gap-2">
                                    <School className="h-4 w-4 text-[#1F5B87]" /> University
                                </label>

                                {schoolsLoading ? (
                                    <Skeleton className="h-11 w-full rounded-xl" />
                                ) : (
                                    <Combobox
                                        placeholder="Select University"
                                        emptyText="No university matches"
                                        value={selectedSchoolId === "" ? undefined : String(selectedSchoolId)}
                                        onChange={(val) => {
                                            if (!val) onSelectSchoolId("");
                                            else onSelectSchoolId(parseInt(val, 10));
                                            onSelectProgramIdx("");
                                        }}
                                        disabled={!!schoolsErr || analyzing}
                                        items={list.map((s) => ({ value: String(s.id), label: s.name }))}
                                    />
                                )}
                            </div>

                            {/* Program */}
                            <div className="xl:col-span-3 min-w-0">
                                <label className="mb-1 block text-sm font-medium text-muted-foreground flex items-center gap-2">
                                    <GraduationCap className="h-4 w-4 text-[#1F5B87]" /> Program
                                </label>

                                {!selectedSchool || selectedSchoolId === "" ? (
                                    <Button
                                        variant="outline"
                                        className="h-11 w-full justify-start whitespace-nowrap rounded-xl border"
                                        style={{ borderColor: ISP_COLORS.navy }}
                                        disabled
                                    >
                                        Select a university first
                                    </Button>
                                ) : programs.length === 0 ? (
                                    <Button
                                        variant="outline"
                                        className="h-11 w-full justify-start whitespace-nowrap rounded-xl border"
                                        style={{ borderColor: ISP_COLORS.navy }}
                                        disabled
                                    >
                                        No programs available
                                    </Button>
                                ) : (
                                    <Combobox
                                        placeholder="Select Program"
                                        emptyText="No program matches"
                                        value={
                                            selectedProgramIdx === "" ? undefined : String(selectedProgramIdx)
                                        }
                                        onChange={(val) =>
                                            onSelectProgramIdx(val ? parseInt(val, 10) : "")
                                        }
                                        disabled={analyzing}
                                        items={programs.map((p, i) => ({
                                            value: String(i),
                                            label: p.name,
                                        }))}
                                    />
                                )}
                            </div>

                            {/* URL with leading icon */}
                            <div className="xl:col-span-3 min-w-0">
                                <label className="mb-1 block text-sm font-medium text-muted-foreground flex items-center gap-2">
                                    <LinkIcon className="h-4 w-4 text-[#1F5B87]" /> Or paste program URL
                                </label>

                                <div className="flex items-center gap-2 min-w-0">
                                    <div className="relative flex-1 min-w-0">
                                        <span className="pointer-events-none absolute inset-y-0 left-3 inline-flex items-center">
                                            <LinkIcon className="h-4 w-4 opacity-60 text-[#1F5B87]" />
                                        </span>
                                        <Input
                                            placeholder="https://example.edu/programs/compsci"
                                            value={url}
                                            onChange={(e) => onUrlChange(e.target.value)}
                                            disabled={analyzing}
                                            aria-invalid={urlLooksWrong || hostBlocked}
                                            className={cn(
                                                "h-11 pl-9 pr-10 rounded-xl",
                                                "bg-background/70 backdrop-blur",
                                                "focus-visible:ring-2 focus-visible:ring-[#1E86C8] border",
                                                "border-[#1F5B87]/30"
                                            )}
                                        />
                                    </div>

                                    {url ? (
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => onUrlChange("")}
                                            title="Clear URL"
                                            className="h-11 w-11 shrink-0 rounded-xl"
                                        >
                                            <Eraser className="h-4 w-4" />
                                        </Button>
                                    ) : null}
                                </div>

                                {urlLooksWrong && (
                                    <p className="mt-1 text-xs text-destructive flex items-center gap-1">
                                        <AlertCircle className="h-3.5 w-3.5" /> Enter a valid http(s) URL
                                    </p>
                                )}
                                {!urlLooksWrong && hostBlocked && (
                                    <p className="mt-1 text-xs text-destructive flex items-center gap-1">
                                        <AlertCircle className="h-3.5 w-3.5" />
                                        This host isn’t allowed here.
                                    </p>
                                )}
                            </div>

                            {/* Actions */}
                            <div className="xl:col-span-3 flex flex-wrap items-end justify-end gap-2">
                                {/* Browse */}
                                {!!browseUrl &&
                                    safeIsValidHttpUrl(browseUrl) &&
                                    !browseBlocked ? (
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant="outline"
                                                asChild
                                                className="h-11 px-4 min-w-[130px] rounded-xl whitespace-nowrap shrink-0 border"
                                                aria-label="Open program page"
                                                style={{ borderColor: ISP_COLORS.navy }}
                                            >
                                                <a
                                                    href={browseUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    <span className="inline-flex items-center gap-2">
                                                        Browse
                                                        <ExternalLink className="h-4 w-4" />
                                                    </span>
                                                </a>
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>Open the selected program page</TooltipContent>
                                    </Tooltip>
                                ) : !!browseUrl && browseBlocked ? (
                                    <Button
                                        variant="outline"
                                        className="h-11 px-4 min-w-[130px] rounded-xl whitespace-nowrap shrink-0"
                                        disabled
                                        title="Browse blocked by whitelist"
                                        style={{ borderColor: ISP_COLORS.navy }}
                                    >
                                        <span className="inline-flex items-center gap-2">
                                            Browse
                                            <ExternalLink className="h-4 w-4" />
                                        </span>
                                    </Button>
                                ) : null}

                                {/* AI Targeted (primary brand gradient) */}
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            onClick={onRun}
                                            disabled={analyzing || !canRun}
                                            aria-label="Run AI Targeted"
                                            className={cn(
                                                "h-11 px-5 min-w-[156px] rounded-xl whitespace-nowrap shrink-0 text-white shadow-sm",
                                                "hover:opacity-95 active:scale-[0.99]",
                                                "disabled:text-muted-foreground"
                                            )}
                                            style={{
                                                background: `linear-gradient(90deg, ${ISP_COLORS.navy}, ${ISP_COLORS.blue})`,
                                            }}
                                        >
                                            <Sparkles className="mr-2 h-4 w-4" /> AI Targeted
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        Analyze the selected program or pasted URL
                                    </TooltipContent>
                                </Tooltip>

                                {/* Clear */}
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            variant="ghost"
                                            onClick={onClear}
                                            disabled={analyzing || (!selectedSchoolId && !url)}
                                            aria-label="Clear Targeted"
                                            className="h-11 px-4 min-w-[110px] rounded-xl whitespace-nowrap shrink-0"
                                        >
                                            <Eraser className="mr-2 h-4 w-4" /> Clear
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        Clear targeted selection & URL
                                    </TooltipContent>
                                </Tooltip>
                            </div>
                        </div>

                        {/* helper row */}
                        <div className="mt-3 text-xs text-muted-foreground">
                            Tip: Pick a university & program, or paste a program URL. Then hit{" "}
                            <span
                                className="font-medium px-1 py-0.5 rounded"
                                style={{ backgroundColor: ISP_NAVY_BG, color: ISP_COLORS.navy }}
                            >
                                AI Targeted
                            </span>
                            .
                        </div>
                    </CardContent>
                </Card>
            </motion.div>
        </TooltipProvider>
    );
}

export default function TargetedControls(props: Props) {
    return (
        <ErrorBoundary fallback={<div className="p-3 text-sm">Couldn't render targeted controls.</div>}>
            <TargetedControlsInner {...props} />
        </ErrorBoundary>
    );
}
