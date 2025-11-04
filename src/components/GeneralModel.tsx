"use client";
import * as React from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Filter, RefreshCw, ExternalLink, Info, School, MapPin, GraduationCap, Search } from "lucide-react";

/* shadcn-ui */
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

/* ---------------- Theme (International Scholars palette → CSS vars) ---------------- */
const ISP = {
    navy: "#1F5B87",
    blue: "#1E86C8",
    green: "#3CA26B",
    accent: "#F39A2E",
    dark: "#2E2E2E",
    white: "#FFFFFF",
};

/* ----- Radix-safe sentinel values (never use empty string in <SelectItem value>) ----- */
const ANY_FIELD = "__ANY_FIELD__";
const ANY_LOCATION = "__ANY_LOCATION__";
const ANY_LEVEL = "__ANY_LEVEL__";

/* ------------------------------ Types ------------------------------ */
export type DegreeLevel = "certificate" | "associate" | "bachelor" | "master" | "doctorate";

export type SchoolRecord = {
    id: string | number;
    school: string;
    program: string;
    field: string;     // e.g., "Computer & Information Systems"
    location: string;  // e.g., "California", "Online", "New York"
    level: DegreeLevel;
    tuitionUSD?: number;
    link?: string;
    type?: string;     // Public / Private not-for-profit / etc.
    ratio?: string;    // e.g., "15:1"
};

export type FilterOptions = {
    fields: string[];
    locations: string[];
    levels: { value: DegreeLevel; label: string }[];
};

export type FilterState = {
    field?: string;
    location?: string;
    level?: DegreeLevel;
    q?: string; // free-text search
};

export type FilterModuleProps = {
    /** Full dataset to filter */
    data: SchoolRecord[];
    /** Options to populate selects */
    options: FilterOptions;
    /** Controlled/initial filter state */
    initial?: FilterState;
    /** Callback whenever filters change */
    onChange?: (state: FilterState, results: SchoolRecord[]) => void;
    /** Max number of results to show per page */
    pageSize?: number;
    /** Hide the module header (chip badges) */
    minimal?: boolean;
};

/* --------------------------- Utilities --------------------------- */
function formatMoney(n?: number) {
    if (n == null || Number.isNaN(n)) return "—";
    try {
        return n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
    } catch {
        return `$${n.toLocaleString()}`;
    }
}
function byAlpha<T>(get: (t: T) => string) {
    return (a: T, b: T) => get(a).localeCompare(get(b));
}
const short = (s?: string, n = 100) => (s && s.length > n ? s.slice(0, n) + "…" : s || "");
const labelLevel = (lvl: DegreeLevel) =>
    lvl === "certificate" ? "Certificate" :
        lvl === "associate" ? "Associate / Community" :
            lvl === "bachelor" ? "Bachelors / Undergraduate" :
                lvl === "master" ? "Masters / Graduate" : "Doctorate";

/* ---------------------------- Component ---------------------------- */
export default function Generalmodel({
    data,
    options,
    initial,
    onChange,
    pageSize = 20,
    minimal = false,
}: FilterModuleProps) {
    const reduced = useReducedMotion();

    const [state, setState] = React.useState<FilterState>(() => ({
        field: initial?.field,
        location: initial?.location,
        level: initial?.level,
        q: initial?.q ?? "",
    }));
    const [page, setPage] = React.useState(1);

    // derived results
    const results = React.useMemo(() => {
        const q = state.q?.trim().toLowerCase() ?? "";
        const matches = data.filter((row) => {
            const okField = !state.field || row.field === state.field;
            const okLoc = !state.location || row.location === state.location;
            const okLvl = !state.level || row.level === state.level;
            const okQ =
                !q ||
                row.school.toLowerCase().includes(q) ||
                row.program.toLowerCase().includes(q);
            return okField && okLoc && okLvl && okQ;
        });
        return matches.sort(byAlpha((r) => r.school)).slice();
    }, [data, state.field, state.level, state.location, state.q]);

    const paged = React.useMemo(() => {
        const start = (page - 1) * pageSize;
        return results.slice(start, start + pageSize);
    }, [results, page, pageSize]);

    React.useEffect(() => {
        onChange?.(state, results);
    }, [state, results, onChange]);

    // when filters change, reset to page 1
    React.useEffect(() => setPage(1), [state.field, state.level, state.location, state.q]);

    const clear = () => setState({ q: "" });

    return (
        <section
            className="space-y-4"
            style={{
                // expose palette at component boundary
                // @ts-ignore
                "--isp-navy": ISP.navy,
                "--isp-blue": ISP.blue,
                "--isp-green": ISP.green,
                "--isp-accent": ISP.accent,
            }}
        >
            {!minimal && (
                <header className="flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-2">
                        <Badge
                            className="rounded-xl text-white"
                            style={{ background: `linear-gradient(135deg, ${ISP.navy}, ${ISP.blue})` }}
                        >
                            <Filter className="mr-2 h-4 w-4" /> General — Filter
                        </Badge>
                        <Badge variant="outline" className="rounded-xl border text-[color:var(--isp-navy)]">
                            <Info className="mr-1 h-3 w-3" /> Field · Location · Level
                        </Badge>
                    </div>
                    <div className="text-sm text-muted-foreground">
                        {results.length} match{results.length === 1 ? "" : "es"}
                    </div>
                </header>
            )}

            <Card className="rounded-2xl shadow-sm border">
                <CardHeader className="pb-3">
                    <CardTitle className="text-base">Find programs</CardTitle>
                    <CardDescription>
                        Select a field of study, pick a location, and choose your level. You can also search by school or program name.
                    </CardDescription>
                </CardHeader>

                <CardContent className="space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                        {/* Field */}
                        <div className="space-y-1">
                            <label className="text-xs font-medium">
                                <School className="inline mr-1 h-3 w-3" /> Field of Study
                            </label>
                            <Select
                                value={state.field ?? ANY_FIELD}
                                onValueChange={(v) => setState((s) => ({ ...s, field: v === ANY_FIELD ? undefined : v }))}
                            >
                                <SelectTrigger className="rounded-xl">
                                    <SelectValue placeholder="Any field" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={ANY_FIELD}>Any field</SelectItem>
                                    {options.fields.map((f) => (
                                        <SelectItem key={f} value={f}>{f}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Location */}
                        <div className="space-y-1">
                            <label className="text-xs font-medium">
                                <MapPin className="inline mr-1 h-3 w-3" /> Location
                            </label>
                            <Select
                                value={state.location ?? ANY_LOCATION}
                                onValueChange={(v) => setState((s) => ({ ...s, location: v === ANY_LOCATION ? undefined : v }))}
                            >
                                <SelectTrigger className="rounded-xl">
                                    <SelectValue placeholder="Any location" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={ANY_LOCATION}>Any location</SelectItem>
                                    {options.locations.map((loc) => (
                                        <SelectItem key={loc} value={loc}>{loc}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Level */}
                        <div className="space-y-1">
                            <label className="text-xs font-medium">
                                <GraduationCap className="inline mr-1 h-3 w-3" /> Degree Level
                            </label>
                            <Select
                                value={state.level ?? ANY_LEVEL}
                                onValueChange={(v) =>
                                    setState((s) => ({ ...s, level: v === ANY_LEVEL ? undefined : (v as DegreeLevel) }))
                                }
                            >
                                <SelectTrigger className="rounded-xl">
                                    <SelectValue placeholder="Any level" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={ANY_LEVEL}>Any level</SelectItem>
                                    {options.levels.map((lv) => (
                                        <SelectItem key={lv.value} value={lv.value}>{lv.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Free-text */}
                        <div className="space-y-1">
                            <label className="text-xs font-medium">
                                <Search className="inline mr-1 h-3 w-3" /> Search
                            </label>
                            <div className="flex gap-2">
                                <Input
                                    value={state.q ?? ""}
                                    onChange={(e) => setState((s) => ({ ...s, q: e.target.value }))}
                                    placeholder="School or program name"
                                    className="rounded-xl"
                                />
                                <Button variant="outline" className="rounded-xl" onClick={clear} title="Clear filters">
                                    <RefreshCw className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    </div>

                    <Separator className="my-1" />

                    {/* Results */}
                    <AnimatePresence mode="popLayout">
                        <motion.ul
                            role="list"
                            initial={reduced ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.18 }}
                            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
                        >
                            {paged.map((r) => (
                                <motion.li key={r.id} layout>
                                    <ResultCard row={r} />
                                </motion.li>
                            ))}
                            {paged.length === 0 && (
                                <div className="text-sm text-muted-foreground">No matches. Try widening your filters.</div>
                            )}
                        </motion.ul>
                    </AnimatePresence>

                    {/* Pagination */}
                    {results.length > pageSize && (
                        <div className="flex items-center justify-between pt-1">
                            <div className="text-xs text-muted-foreground">
                                Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, results.length)} of {results.length}
                            </div>
                            <div className="flex gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="rounded-xl"
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    disabled={page === 1}
                                >
                                    Prev
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="rounded-xl"
                                    onClick={() => setPage((p) => (p * pageSize < results.length ? p + 1 : p))}
                                    disabled={page * pageSize >= results.length}
                                >
                                    Next
                                </Button>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>
        </section>
    );
}

/* --------------------------- Result Card --------------------------- */
function ResultCard({ row }: { row: SchoolRecord }) {
    return (
        <Card className="rounded-2xl border shadow-sm overflow-hidden">
            <CardHeader className="pb-2">
                <CardTitle className="text-base flex flex-wrap items-center gap-2">
                    <span className="font-semibold" title={row.school}>{short(row.school, 60)}</span>
                    <Badge variant="secondary" className="rounded-xl">{labelLevel(row.level)}</Badge>
                </CardTitle>
                <CardDescription className="text-xs">
                    {short(row.program, 110)}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                    <span className="text-muted-foreground"><School className="inline mr-1 h-3 w-3" /> {row.field}</span>
                    <span className="text-muted-foreground"><MapPin className="inline mr-1 h-3 w-3" /> {row.location}</span>
                    {row.type && (<span className="text-muted-foreground">Type: {row.type}</span>)}
                    {row.ratio && (<span className="text-muted-foreground">Ratio: {row.ratio}</span>)}
                </div>
                <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Est. tuition: <strong>{formatMoney(row.tuitionUSD)}</strong></span>
                    {row.link && (
                        <Button asChild size="sm" className="rounded-xl">
                            <a href={row.link} target="_blank" rel="noopener noreferrer" aria-label="Open program page (new tab)">
                                Program page <ExternalLink className="ml-1 h-4 w-4" />
                            </a>
                        </Button>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}

/* ----------------------------- Demo (optional) ----------------------------- */
export function DemoFilterModule() {
    const options: FilterOptions = {
        fields: [
            "Computer & Information Systems",
            "Engineering",
            "Business/Management",
            "ESL & English Language",
            "Health Professions",
        ],
        locations: ["Online", "California", "New York", "Texas", "Florida", "Virginia", "Georgia"],
        levels: [
            { value: "certificate", label: "Certificate" },
            { value: "associate", label: "Associate / Community" },
            { value: "bachelor", label: "Bachelors / Undergraduate" },
            { value: "master", label: "Masters / Graduate" },
            { value: "doctorate", label: "Doctorate" },
        ],
    };

    const data: SchoolRecord[] = [
        {
            id: 1,
            school: "Brenau University",
            program: "MS in Information Systems",
            field: "Computer & Information Systems",
            location: "Georgia",
            level: "master",
            tuitionUSD: 28510,
            link: "https://example.com/brenau",
            type: "Private not-for-profit",
            ratio: "11:1",
        },
        {
            id: 2,
            school: "CUNY - Borough of Manhattan Community College",
            program: "A.S. in Computer Science",
            field: "Computer & Information Systems",
            location: "New York",
            level: "associate",
            tuitionUSD: 7200,
            link: "https://example.com/bmcc",
            type: "Public",
            ratio: "18:1",
        },
        {
            id: 3,
            school: "Johns Hopkins Whiting School of Engineering",
            program: "MSE in Data Science",
            field: "Engineering",
            location: "Maryland",
            level: "master",
            tuitionUSD: 56313,
            link: "https://example.com/jhu",
            type: "Private not-for-profit",
            ratio: "35:1",
        },
        {
            id: 4,
            school: "South Dakota School of Mines and Technology",
            program: "B.S. in Computer Engineering",
            field: "Engineering",
            location: "South Dakota",
            level: "bachelor",
            tuitionUSD: 17400,
            link: "https://example.com/sdsmt",
            type: "Public",
            ratio: "15:1",
        },
        {
            id: 5,
            school: "George Mason University",
            program: "B.S. in Information Technology",
            field: "Computer & Information Systems",
            location: "Virginia",
            level: "bachelor",
            tuitionUSD: 36024,
            link: "https://example.com/gmu",
            type: "Public",
            ratio: "16:1",
        },
        {
            id: 6,
            school: "Full Sail University",
            program: "M.S. in Game Design",
            field: "Computer & Information Systems",
            location: "Florida",
            level: "master",
            tuitionUSD: 88000,
            link: "https://example.com/full-sail",
            type: "Private for-profit",
            ratio: "8:1",
        },
    ];

    return <Generalmodel data={data} options={options} />;
}
