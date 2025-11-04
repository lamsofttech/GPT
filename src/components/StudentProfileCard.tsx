// src/components/StudentProfileCard.tsx
import React, { useEffect, useMemo, useState } from "react";
import defaultAvatar from "../assets/profile.png";

/* shadcn-ui */
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";

/* icons */
import {
  RefreshCw,
  Mail,
  GraduationCap,
  School,
  Award,
  ShieldCheck,
  Sparkles,
  AlertCircle,
  ArrowDownToLine,
  User,
} from "lucide-react";

/* ===========================================
   TYPES
=========================================== */
export type Glance = {
  email: string;
  intake: string | null;
  photo_url: string | null;
  name: string | null;
  gpa: string | number | null;
  undergrad: { degree: string | null; university: string | null };
  ms_interest: string | null;
  gre_done: boolean;
  funding_preference: string | null;
  tests?: {
    gre?: { taken?: boolean; total?: number; verbal?: number; quant?: number; awa?: number; date?: string };
    gmat?: { taken?: boolean; total?: number; quant?: number; verbal?: number; ir?: number; awa?: number; date?: string };
    toefl?: { taken?: boolean; total?: number; reading?: number; listening?: number; speaking?: number; writing?: number; date?: string };
    ielts?: { taken?: boolean; overall?: number; bands?: { r?: number; l?: number; s?: number; w?: number }; date?: string };
    other?: Array<{ name: string; taken?: boolean; score_label?: string; breakdown?: Record<string, number | string>; date?: string }>;
  };
  tests_summary?: "no_exams_done";
  skills?: string[] | null;
};

const API_ENDPOINT =
  "https://finsapdev.qhtestingserver.com/login/main/ken/student-management/school-application/student_profile.php";

const PROFILE_PDF_ENDPOINT =
  "https://finsapdev.qhtestingserver.com/login/member/dashboard/profile_pdf.php";

/* ===========================================
   UTILS
=========================================== */
function isHttpUrl(s?: string | null) {
  if (!s) return false;
  const t = String(s).trim();
  return /^https?:\/\//i.test(t);
}
function emptyToDash(x: any): string {
  if (x === null || x === undefined) return "—";
  const s = (x as any)?.toString?.() ?? String(x);
  return s.trim() === "" ? "—" : s;
}
function fmtDate(d?: string) {
  if (!d) return "";
  try {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return d;
    return dt.toLocaleDateString();
  } catch {
    return d || "";
  }
}
function hasAny(entry: Record<string, any> | undefined | null, keys: string[]) {
  if (!entry) return false;
  return keys.some((k) => {
    const v = (entry as any)[k];
    if (v === null || v === undefined) return false;
    if (typeof v === "number" && isFinite(v)) return true;
    const s = String(v).trim();
    return s !== "" && s.toLowerCase() !== "null";
  });
}
function scoreFromProfile(d: Glance) {
  let score = 0;
  const checks = [
    !!d.name,
    !!d.email,
    !!d.intake,
    !!d.gpa,
    !!d.undergrad?.degree,
    !!d.undergrad?.university,
    !!(d.tests && (d.tests.gre || d.tests.gmat || d.tests.toefl || d.tests.ielts)),
    Array.isArray(d.skills) && d.skills.length > 0,
    !!d.funding_preference,
  ];
  const step = Math.floor(100 / checks.length);
  checks.forEach((ok) => (score += ok ? step : 0));
  return Math.min(100, score);
}

/* ===========================================
   SMALL HELPER: smart truncation with tooltip
=========================================== */
function TruncText({
  text,
  className = "",
  maxChars = 24,
  title,
}: {
  text: string | number | null | undefined;
  className?: string;
  maxChars?: number;
  title?: string;
}) {
  const str = text == null ? "" : String(text);
  const showTooltip = str.length > maxChars;
  const body = (
    <span className={`block truncate ${className}`} aria-label={str}>
      {str || "—"}
    </span>
  );
  if (!showTooltip) return body;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{body}</TooltipTrigger>
      <TooltipContent className="max-w-xs break-words">
        <span className="font-medium">{title ?? str}</span>
      </TooltipContent>
    </Tooltip>
  );
}

/* ===========================================
   COMPONENT
=========================================== */
export default function StudentProfileCard({
  email,
  intake,
  autoFetch = true,
  className,
  style,
  onEmailChange,
  onIntakeChange,
  pdfEnabled = true, // default true; but we don't rely on it to enable the button
  analyzing,
  onDownloadPdf,
}: {
  email: string;
  intake?: string;
  autoFetch?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onEmailChange?: (v: string) => void;
  onIntakeChange?: (v: string) => void;
  pdfEnabled?: boolean;
  analyzing?: boolean;
  onDownloadPdf?: () => void;
}) {
  const [data, setData] = useState<Glance | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [imgSrc, setImgSrc] = useState<string>(defaultAvatar);

  const url = useMemo(() => {
    const u = new URL(API_ENDPOINT);
    if (email) u.searchParams.set("email", email);
    if (intake) u.searchParams.set("intake", intake);
    u.searchParams.set("_", String(Date.now()));
    return u.toString();
  }, [email, intake]);

  async function fetchData(signal?: AbortSignal) {
    if (!email) return;
    setLoading(true);
    setErr(null);
    try {
      const r = await fetch(url, {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        signal,
        headers: { Accept: "application/json" },
      });

      const ct = r.headers.get("content-type") || "";
      const isJSON = ct.toLowerCase().includes("application/json");
      if (!r.ok) {
        let serverMsg = "";
        if (isJSON) {
          try {
            const j = await r.json();
            serverMsg = j?.error ? ` – ${String(j.error)}` : "";
          } catch { }
        }
        throw new Error(`HTTP ${r.status} ${r.statusText}${serverMsg}`);
      }

      const payload = isJSON ? await r.json() : null;
      if (!payload) throw new Error("Empty response from server");
      if ((payload as any).error) throw new Error(String((payload as any).error));

      const profile = payload as Glance;
      setData(profile);
      setImgSrc(isHttpUrl(profile.photo_url) ? profile.photo_url!.trim() : (defaultAvatar as string));
    } catch (e: any) {
      if (e?.name === "AbortError") return;
      setErr(e?.message || String(e));
      setData(null);
      setImgSrc(defaultAvatar);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!email || !autoFetch) {
      setImgSrc(defaultAvatar);
      return;
    }
    const ac = new AbortController();
    fetchData(ac.signal);
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, autoFetch]);

  function handleImgError() {
    if (imgSrc !== defaultAvatar) setImgSrc(defaultAvatar);
  }

  // Always allow download when an email exists.
  function handleDownloadPdf() {
    if (!email) return;
    if (onDownloadPdf) {
      onDownloadPdf();
      return;
    }
    const q = new URLSearchParams({ email });
    if (intake) q.set("intake", intake);

    // Open your hosted PHP generator (avoids CORS because it's a navigation)
    const win = window.open(`${PROFILE_PDF_ENDPOINT}?${q.toString()}`, "_blank", "noopener,noreferrer");
    // Optional: if popup blocked, fall back to same-tab navigation
    if (!win) {
      window.location.href = `${PROFILE_PDF_ENDPOINT}?${q.toString()}`;
    }
  }

  const noEmail = !email;

  return (
    <Card
      role="region"
      aria-busy={loading || undefined}
      aria-live="polite"
      className={[
        "relative overflow-hidden w-full border border-slate-200 rounded-3xl shadow-lg/40",
        "bg-white/70 backdrop-blur supports-[backdrop-filter]:bg-white/70",
        "ring-1 ring-inset ring-slate-200",
        className || "",
      ].join(" ")}
      style={style}
    >
      {/* Animated gradient ribbon */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(60%_100%_at_50%_-10%,rgba(99,102,241,0.25),rgba(56,189,248,0.15)_70%,transparent)]" />

      <CardHeader className="relative z-10 px-5 pt-5 pb-0">
        <div className="flex items-start gap-4">
          {/* Avatar with animated ring */}
          <div className="relative shrink-0">
            <div className="absolute -inset-1 rounded-full bg-gradient-to-tr from-indigo-400 to-sky-400 opacity-30 blur-md animate-pulse" />
            <div className="relative size-[84px] rounded-full overflow-hidden ring-2 ring-white shadow-md bg-slate-50">
              <img
                src={imgSrc}
                onError={handleImgError}
                alt={data?.name || email || "Student photo"}
                width={84}
                height={84}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Heading + quick-edit */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-extrabold tracking-tight text-slate-900 text-lg">
                Student Profile
              </h3>
              <Badge variant="secondary" className="rounded-lg font-semibold">Masters Fit</Badge>
              {intake ? (
                <Badge className="rounded-lg bg-amber-50 text-amber-700 border-amber-200">{intake}</Badge>
              ) : null}
              {analyzing ? (
                <Badge className="rounded-lg bg-sky-50 text-sky-700 border-sky-200">Analyzing…</Badge>
              ) : null}
            </div>

            {/* Inline quick edit row */}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 opacity-60" />
                <Input
                  value={email}
                  onChange={(e) => onEmailChange?.(e.target.value)}
                  placeholder="student@email.com"
                  className="pl-9 h-9 rounded-xl w-[240px]"
                />
              </div>
              <div className="relative">
                <GraduationCap className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 opacity-60" />
                <Input
                  value={intake || ""}
                  onChange={(e) => onIntakeChange?.(e.target.value)}
                  placeholder="e.g., Fall 2025"
                  className="pl-9 h-9 rounded-xl w-[160px]"
                />
              </div>

              <div className="ml-auto flex items-center gap-2">
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => fetchData()}
                        disabled={loading || noEmail}
                        className="rounded-xl"
                      >
                        <RefreshCw className="mr-1.5 h-4 w-4" />
                        Refresh
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Refresh profile from server</TooltipContent>
                  </Tooltip>
                </TooltipProvider>

                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="sm"
                        onClick={handleDownloadPdf}
                        disabled={noEmail} // only requires an email
                        className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white hover:opacity-95"
                      >
                        <ArrowDownToLine className="mr-1.5 h-4 w-4" />
                        PDF
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Download profile as PDF</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="relative z-10 px-5 pb-5 pt-4">
        {noEmail ? (
          <div className="text-slate-600 px-1 py-3">
            Set the student email above to load a profile.
          </div>
        ) : err ? (
          <Alert className="border-red-200 bg-red-50 text-red-800">{err}</Alert>
        ) : loading && !data ? (
          <ProfileSkeleton />
        ) : !data ? (
          <div className="text-slate-600 px-1 py-3">No profile yet.</div>
        ) : (
          <TooltipProvider>
            <div className="grid gap-5">
              {/* Hero stats row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <StatTile
                  icon={<Award className="h-4 w-4" />}
                  label="GPA"
                  value={emptyToDash(data.gpa)}
                  tone="indigo"
                />
                <StatTile
                  icon={<School className="h-4 w-4" />}
                  label="Undergrad"
                  value={
                    data.undergrad?.degree || data.undergrad?.university
                      ? `${emptyToDash(data.undergrad?.degree)}${data.undergrad?.degree && data.undergrad?.university ? " · " : ""}${emptyToDash(data.undergrad?.university)}`
                      : "—"
                  }
                  tone="sky"
                />
                <StatTile
                  icon={<ShieldCheck className="h-4 w-4" />}
                  label="Funding"
                  value={emptyToDash(data.funding_preference)}
                  tone="emerald"
                />
              </div>

              {/* Tabs */}
              <Tabs defaultValue="overview" className="pt-1">
                <TabsList className="rounded-xl">
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="exams">Exams</TabsTrigger>
                  <TabsTrigger value="skills">Skills</TabsTrigger>
                  <TabsTrigger value="readiness">Readiness</TabsTrigger>
                </TabsList>

                {/* All */}
                <TabsContent value="all" className="mt-3">
                  <div className="rounded-2xl border border-slate-200 bg-white/70 p-3 text-sm font-semibold text-slate-900">
                    All
                  </div>
                </TabsContent>

                {/* Overview */}
                <TabsContent value="overview" className="mt-3">
                  <div className="grid md:grid-cols-2 gap-3">
                    <InfoTile
                      title="MS Interest"
                      body={emptyToDash(data.ms_interest)}
                    />
                    <InfoTile
                      title="Full name"
                      body={
                        <span className="inline-flex items-center gap-1">
                          <User className="h-4 w-4 opacity-60" />
                          <TruncText text={data.name} maxChars={28} />
                        </span>
                      }
                      noTooltip
                    />
                  </div>
                </TabsContent>

                {/* Exams */}
                <TabsContent value="exams" className="mt-3">
                  <div className="space-y-2">
                    {renderExams(data)}
                  </div>
                </TabsContent>

                {/* Skills */}
                <TabsContent value="skills" className="mt-3">
                  {Array.isArray(data.skills) && data.skills.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {data.skills.map((s, i) => (
                        <Badge key={`${s}-${i}`} variant="secondary" className="px-2.5 py-1 rounded-full">
                          <Sparkles className="mr-1 h-3.5 w-3.5 opacity-70" />
                          {s}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <Alert className="border-amber-200 bg-amber-50 text-amber-800">No skills listed.</Alert>
                  )}
                </TabsContent>

                {/* Readiness */}
                <TabsContent value="readiness" className="mt-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span>Profile completeness</span>
                      <span className="font-medium text-slate-800">{scoreFromProfile(data)}%</span>
                    </div>
                    <Progress value={scoreFromProfile(data)} aria-label="Profile completeness" />
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          </TooltipProvider>
        )}
      </CardContent>
    </Card>
  );
}

/* ===========================================
   SUBCOMPONENTS
=========================================== */
function StatTile({
  icon,
  label,
  value,
  tone = "indigo",
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  tone?: "indigo" | "sky" | "emerald";
}) {
  const toneBg =
    tone === "indigo"
      ? "from-indigo-500/12 to-blue-500/12"
      : tone === "sky"
        ? "from-sky-500/12 to-cyan-500/12"
        : "from-emerald-500/12 to-teal-500/12";
  const toneText =
    tone === "indigo"
      ? "text-indigo-700"
      : tone === "sky"
        ? "text-sky-700"
        : "text-emerald-700";

  return (
    <div className={`rounded-2xl border border-slate-200 bg-gradient-to-br ${toneBg} p-3`}>
      <div className="flex items-center gap-2">
        <div className={`inline-flex items-center justify-center rounded-xl bg-white/80 ring-1 ring-slate-200 p-2 ${toneText}`}>
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xs text-slate-500">{label}</div>
          <TruncText text={value} maxChars={28} className="text-base font-semibold text-slate-900" />
        </div>
      </div>
    </div>
  );
}

function InfoTile({
  title,
  body,
  noTooltip = false,
}: {
  title: string;
  body: React.ReactNode;
  noTooltip?: boolean;
}) {
  const asString = typeof body === "string" || typeof body === "number" ? String(body) : null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white/70 p-3">
      <div className="text-xs text-slate-500">{title}</div>
      <div className="mt-0.5">
        {asString && !noTooltip ? (
          <TruncText text={asString} maxChars={36} className="text-sm font-semibold text-slate-900" />
        ) : (
          <div className="text-sm font-semibold text-slate-900">{body}</div>
        )}
      </div>
    </div>
  );
}

function ExamRow({
  name,
  taken,
  parts,
  date,
}: {
  name: string;
  taken?: boolean;
  parts?: Array<[label: string, val?: number | string]>;
  date?: string;
}) {
  const showParts = (parts || []).filter(([, v]) => v !== undefined && v !== null && String(v) !== "");
  return (
    <div className="grid items-center gap-3 md:grid-cols-1 grid-cols-[120px_1fr_auto] rounded-2xl border border-slate-200 bg-white/70 p-3">
      <div className="font-semibold text-slate-900">{name}</div>
      <div className="flex flex-wrap gap-2">
        {showParts.map(([lab, val], i) => (
          <Badge key={i} variant="secondary" className="rounded-full">
            <span className="font-semibold mr-1">{lab}:</span>{" "}
            <TruncText text={val} maxChars={18} className="inline-block align-middle max-w-[10rem]" />
          </Badge>
        ))}
      </div>
      <Badge className={taken ? "bg-sky-50 text-sky-800 border-sky-200" : "bg-amber-50 text-amber-800 border-amber-200"}>
        {taken ? "Done" : "Not done"}
        {date ? ` · ${fmtDate(date)}` : ""}
      </Badge>
    </div>
  );
}

function renderExams(data: Glance) {
  const cards: JSX.Element[] = [];
  const gre = data.tests?.gre;
  if (hasAny(gre, ["total", "verbal", "quant", "awa"])) {
    cards.push(
      <ExamRow
        key="gre"
        name="GRE"
        taken={gre?.taken ?? data.gre_done ?? true}
        date={gre?.date}
        parts={[
          ["Verbal", gre?.verbal],
          ["Quant", gre?.quant],
          ["AWA", gre?.awa],
          ...(gre?.total !== undefined ? ([["Total", gre?.total]] as const) : []),
        ]}
      />
    );
  }
  const gmat = data.tests?.gmat;
  if (hasAny(gmat, ["total", "quant", "verbal", "ir", "awa"])) {
    cards.push(
      <ExamRow
        key="gmat"
        name="GMAT"
        taken={gmat?.taken}
        date={gmat?.date}
        parts={[
          ["Total", gmat?.total],
          ["Quant", gmat?.quant],
          ["Verbal", gmat?.verbal],
          ["IR", gmat?.ir],
          ["AWA", gmat?.awa],
        ]}
      />
    );
  }
  const toefl = data.tests?.toefl;
  if (hasAny(toefl, ["total", "reading", "listening", "speaking", "writing"])) {
    cards.push(
      <ExamRow
        key="toefl"
        name="TOEFL iBT"
        taken={toefl?.taken}
        date={toefl?.date}
        parts={[
          ["Total", toefl?.total],
          ["Reading", toefl?.reading],
          ["Listening", toefl?.listening],
          ["Speaking", toefl?.speaking],
          ["Writing", toefl?.writing],
        ]}
      />
    );
  }
  const ielts = data.tests?.ielts;
  const hasIELTS = !!ielts?.overall || hasAny(ielts?.bands ?? null, ["r", "l", "s", "w"]);
  if (hasIELTS) {
    cards.push(
      <ExamRow
        key="ielts"
        name="IELTS"
        taken={ielts?.taken}
        date={ielts?.date}
        parts={[
          ["Overall", ielts?.overall],
          ["R", ielts?.bands?.r],
          ["L", ielts?.bands?.l],
          ["S", ielts?.bands?.s],
          ["W", ielts?.bands?.w],
        ]}
      />
    );
  }
  (data.tests?.other || []).forEach((ex, idx) => {
    const breakdownPairs = Object.entries(ex.breakdown || {});
    const hasBreakdown = breakdownPairs.some(([, val]) => {
      if (val === null || val === undefined) return false;
      if (typeof val === "number" && isFinite(val)) return true;
      const s = String(val).trim();
      return s !== "" && s.toLowerCase() !== "null";
    });
    if ((ex.score_label && String(ex.score_label).trim() !== "") || hasBreakdown) {
      cards.push(
        <ExamRow
          key={`other-${idx}`}
          name={ex.name || "Exam"}
          taken={ex.taken}
          date={ex.date}
          parts={[["Score", ex.score_label], ...breakdownPairs] as any}
        />
      );
    }
  });

  if (cards.length === 0) {
    return (
      <Alert className="border-amber-200 bg-amber-50 text-amber-800 flex items-center gap-2">
        <AlertCircle className="h-4 w-4" />
        No exams done.
      </Alert>
    );
  }
  return <div className="space-y-2">{cards}</div>;
}

function ProfileSkeleton() {
  return (
    <div className="grid gap-4" aria-hidden>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
        <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
        <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
      </div>
      <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
      <div className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
    </div>
  );
}
