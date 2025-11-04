// src/components/Top5Mini.tsx
import React, { memo, useMemo, useRef, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Loader2,
  Play,
  Trash2,
  Flame,
  CircleHelp,
  Calendar,
  GraduationCap,
  DollarSign,
  Landmark,
  ChevronRight,
  CheckCircle2,
} from "lucide-react";

import type { Top5UI } from "../lib/types";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";

/* ---------------- ISP Theme ---------------- */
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

/* ---------------- tiny utils ---------------- */
const get = (o: any, p: string) => p.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);
function pickFrom(sources: any[], paths: string[]) {
  for (const src of sources) for (const p of paths) {
    const v = get(src, p);
    if (v !== undefined && v !== null && String(v).trim?.() !== "") return v;
  }
  return null;
}
const asNum = (v: any): number | null => {
  if (typeof v === "number" && isFinite(v)) return v;
  if (v == null) return null;
  const n = parseFloat(String(v).replace(/[^\d.-]/g, ""));
  return isFinite(n) ? n : null;
};
const asList = (v: any): string[] =>
  Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,;]+/).map(s => s.trim()).filter(Boolean) : [];

/* ---------------- ranking tone ---------------- */
function rankToneByIndex(idx: number, total: number) {
  if (idx === 0) return { label: "Top pick", tone: "very" as const, title: "Highest ranked" };
  if (idx === 1 || idx === 2 || total <= 3) return { label: "Strong", tone: "likely" as const, title: "Highly recommended" };
  return { label: "Consider", tone: "fair" as const, title: "Worth considering" };
}

/* ----------- formatters ----------- */
function formatIntakeDeadline(rawIntake: any, rawDeadline: any): string | null {
  const extractEnd = (arr: any) => Array.isArray(arr) ? arr[1] ?? arr[0] : (typeof arr === "string" ? arr : null);

  if (rawIntake && typeof rawIntake === "object") {
    const springEnd = extractEnd(rawIntake.spring);
    const fallEnd = extractEnd(rawIntake.fall);
    if (springEnd) return `Intake window — Spring deadline: ${springEnd}`;
    if (fallEnd) return `Intake window — Fall deadline: ${fallEnd}`;
  }
  if (rawDeadline && typeof rawDeadline === "object") {
    const springEnd = extractEnd(rawDeadline.spring);
    const fallEnd = extractEnd(rawDeadline.fall);
    if (springEnd) return `Intake window — Spring deadline: ${springEnd}`;
    if (fallEnd) return `Intake window — Fall deadline: ${fallEnd}`;
  }

  if (typeof rawIntake === "string" && rawIntake) return `Intake: ${rawIntake}`;
  if (typeof rawDeadline === "string" && rawDeadline) return `Deadline: ${rawDeadline}`;
  return null;
}

function formatGPA(actual: number | null, req: number | null): string | null {
  if (actual == null && req == null) return null;
  const aStr = actual != null ? actual.toFixed(2) : "—";
  const rStr = req != null ? req.toFixed(2) : "—";
  let suffix = "";
  if (actual != null && req != null) suffix = actual + 1e-9 >= req ? " (meets)" : " (below)";
  return `GPA: ${aStr} vs required ${rStr}${suffix}`;
}

function displaySchool(it: any) {
  const ex = it?.explain ?? {};
  const ev = ex?.evidence ?? {};
  const srcs = [it, ex, ev, ex?.application, ex?.admission, it?.meta];
  return pickFrom(srcs, ["school", "school_name", "university", "meta.school", "meta.school_name"]) || "—";
}
function displayProgram(it: any) {
  const ex = it?.explain ?? {};
  const ev = ex?.evidence ?? {};
  const srcs = [it, ex, ev, ex?.application, ex?.admission, it?.meta];
  return pickFrom(srcs, ["program", "program_name", "degree", "meta.program", "meta.program_name"]) || null;
}

function formatAppFee(raw: any, moneyFmt: Intl.NumberFormat): string | null {
  if (raw == null) return null;
  if (typeof raw === "number") return moneyFmt.format(raw);
  if (typeof raw === "string") {
    const n = asNum(raw);
    return n != null ? moneyFmt.format(n) : raw;
  }
  if (typeof raw === "object") {
    if (raw.waived === true) return "Waived";
    const amount = asNum(raw.amount ?? raw.raw);
    if (amount != null) return moneyFmt.format(amount);
    return typeof raw.raw === "string" ? raw.raw : null;
  }
  return null;
}

/* --------------- normalize into UI fields --------------- */
function normalizeExplain(item: any, moneyFmt: Intl.NumberFormat) {
  const ex = item?.explain ?? {};
  const meta = item?.meta ?? {};
  const evid = ex?.evidence ?? {};
  const srcs = [item, ex, evid, ex?.normalized, ex?.admission, ex?.application, ex?.requirements, ex?.finance, ex?.funding, meta];

  const rawIntake = pickFrom(srcs, ["intake", "intake_window", "term", "semester", "admission.intake", "application.intake"]);
  const rawDeadline = pickFrom(srcs, ["deadline", "application_deadline", "admission.deadline", "application.deadline", "deadlines"]);
  const intakeText = formatIntakeDeadline(rawIntake, rawDeadline);

  const gpaReq =
    asNum(pickFrom([meta, item], ["gpa.required", "min_gpa", "meta.min_gpa", "requirements.gpa", "gpa.min"])) ?? null;

  const gpaYou =
    asNum(pickFrom([meta, item, ex, item?.profile, ex?.profile, item?.student], [
      "gpa.actual",
      "student_gpa_used",
      "your_gpa",
      "gpa.yours",
      "profile.gpa",
      "student.gpa",
    ])) ?? null;

  const appFeeRaw = pickFrom(srcs, ["application_fee", "app_fee", "fees.application", "application.fee", "normalized.application_fee", "meta.application_fee"]);
  const appFee = formatAppFee(appFeeRaw, moneyFmt);

  const lenders = asList(pickFrom([meta, ...srcs], ["lenders", "finance.lenders", "funding.lenders", "normalized.lenders"]));
  const yearlyCost = asNum(pickFrom(srcs, ["yearly_fee", "finance.yearly_fee", "cost_of_attendance", "finance.coa", "cost.yearly", "normalized.yearly_fee"]));

  const reasonChips: string[] =
    (Array.isArray(item?.reasons) && item.reasons) ||
    (Array.isArray(ex?.positives) && ex.positives) ||
    (Array.isArray(ex?.because_you) && ex.because_you) ||
    [];

  const link = pickFrom([item, meta, item?.links], ["links.program", "link", "meta.links.program"]);

  return { intakeText, gpaReq, gpaYou, appFee, lenders, yearlyCost, reasonChips, link };
}

/* ----------------- visuals ----------------- */
function RankBadge({ index, total }: { index: number; total: number }) {
  const n = index + 1;
  const bg =
    index === 0
      ? `linear-gradient(180deg, ${ISP.accent}, #DB7E12)`
      : index === 1
        ? `linear-gradient(180deg, ${ISP.navy}, ${ISP.blue})`
        : index === 2
          ? `linear-gradient(180deg, ${ISP.green}, #2B7A4E)`
          : `linear-gradient(180deg, ${ISP_TINT.navy}, ${ISP_TINT.blue})`;
  return (
    <div
      className="h-8 w-8 rounded-full grid place-items-center text-[12px] font-extrabold text-white"
      style={{ background: bg, boxShadow: "0 2px 6px rgba(0,0,0,.12)" }}
      title={`Rank #${n} of ${total}`}
      aria-label={`Rank ${n} of ${total}`}
    >
      #{n}
    </div>
  );
}

export type Props = {
  items: Top5UI[];
  onGenerate: () => void;
  onClear?: () => void;
  loading?: boolean;
  email?: string;
  showHeader?: boolean;
  /** i18n/formatting */
  locale?: string;           // e.g., "en-US"
  currency?: string;         // e.g., "USD"
};

function isSafeHttpUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    const u = new URL(url);
    if (u.protocol === "http:" || u.protocol === "https:") return u.toString();
    return null;
  } catch {
    return null;
  }
}

function Chip({
  children,
  icon,
}: { children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div
      className="inline-flex items-center gap-2 rounded-xl border px-2.5 py-1 text-sm"
      style={{ borderColor: `${ISP.navy}33`, backgroundColor: ISP_TINT.navy }}
    >
      {icon}
      <span>{children}</span>
    </div>
  );
}

function ToneBadge({ tone, title }: { tone: "very" | "likely" | "fair"; title: string }) {
  const styles =
    tone === "very"
      ? { bg: `linear-gradient(90deg, ${ISP.accent}, #FFBE63)`, color: "#231F20" }
      : tone === "likely"
        ? { bg: `linear-gradient(90deg, ${ISP.navy}, ${ISP.blue})`, color: "#fff" }
        : { bg: ISP_TINT.green, color: ISP.dark };
  return (
    <span
      className="rounded-xl px-2.5 py-1 text-xs font-medium"
      title={title}
      aria-label={title}
      style={{ background: styles.bg, color: styles.color, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.05)" }}
    >
      {title}
    </span>
  );
}

function Top5Mini({
  items,
  onGenerate,
  onClear,
  loading = false,
  email,
  showHeader = false,
  locale = "en-US",
  currency = "USD",
}: Props) {
  const prefersReducedMotion = useReducedMotion();

  const moneyFmt = useMemo(
    () => new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 2 }),
    [locale, currency]
  );

  const top5 = useMemo(() => {
    const uniq = new Map<string, Top5UI>();
    for (const it of items ?? []) {
      if (!it) continue;
      const school = displaySchool(it);
      const program = displayProgram(it);
      const key = (it as any).program_id ?? `${school}—${program ?? ""}`;
      if (!uniq.has(key)) uniq.set(key, it);
    }
    return Array.from(uniq.values())
      .sort((a: any, b: any) => {
        const ar = typeof a.rank === "number" && a.rank > 0 ? a.rank : Number.POSITIVE_INFINITY;
        const br = typeof b.rank === "number" && b.rank > 0 ? b.rank : Number.POSITIVE_INFINITY;
        return ar - br;
      })
      .slice(0, 5);
  }, [items]);

  const hasItems = top5.length > 0;

  // Focus the first item after generation completes
  const firstItemRef = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    if (!loading && hasItems) firstItemRef.current?.focus();
  }, [loading, hasItems]);

  const listTitleId = "top5-recommendations-title";
  const listDescId = "top5-recommendations-desc";

  return (
    <div className="space-y-4">
      {showHeader && (
        <Card className="border-0 shadow-none bg-transparent">
          <CardContent className="px-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className="rounded-xl border"
                  style={{ borderColor: ISP.navy, color: ISP.navy, backgroundColor: ISP_TINT.navy }}
                >
                  Top-5 Recommendations
                </Badge>
                <span className="text-sm opacity-70">Quick shortlist</span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={onGenerate}
                  disabled={loading}
                  className="rounded-xl text-white"
                  aria-busy={loading ? "true" : "false"}
                  aria-label={loading ? "Generating five recommendations" : "Generate five recommendations"}
                  style={{ background: `linear-gradient(90deg, ${ISP.navy}, ${ISP.blue})` }}
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Play className="mr-2 size-4" aria-hidden="true" />
                      Generate 5
                    </>
                  )}
                </Button>
                {onClear && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={onClear}
                    disabled={!hasItems || loading}
                    className="rounded-xl"
                    aria-label="Clear the current recommendations"
                    style={{ borderColor: ISP.navy, color: ISP.navy }}
                  >
                    <Trash2 className="mr-2 size-4" aria-hidden="true" />
                    Clear
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card
        aria-labelledby={listTitleId}
        aria-describedby={listDescId}
        className="supports-[backdrop-filter]:bg-background/70 backdrop-blur rounded-2xl shadow-md border"
        style={{ borderColor: `${ISP.navy}40` }}
      >
        <CardHeader className="pb-2">
          <CardTitle id={listTitleId} className="text-base flex items-center gap-2">
            <Flame className="size-4" aria-hidden="true" /> Recommendations
          </CardTitle>
          <CardDescription id={listDescId} className="text-xs">
            Top-5 programs ranked best to worst with application details.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3">
          {/* Empty state */}
          {!loading && !hasItems && (
            <div
              className="flex items-center justify-between rounded-xl border p-4"
              role="status"
              aria-live="polite"
              style={{ borderColor: `${ISP.navy}33`, backgroundColor: ISP_TINT.navy }}
            >
              <div className="text-sm opacity-80 flex items-center gap-2">
                <CircleHelp className="size-4" aria-hidden="true" />
                <span>No recommendations yet.</span>
              </div>
              <Button
                size="sm"
                onClick={onGenerate}
                className="rounded-xl text-white"
                aria-label="Generate five recommendations"
                style={{ background: `linear-gradient(90deg, ${ISP.navy}, ${ISP.blue})` }}
              >
                <Play className="mr-2 size-4" aria-hidden="true" />
                Generate 5
              </Button>
            </div>
          )}

          {/* Loading skeleton */}
          <AnimatePresence initial={false}>
            {loading && (
              <ul
                className="space-y-3"
                aria-busy="true"
                aria-live="polite"
                role="status"
              >
                {Array.from({ length: 5 }).map((_, i) => (
                  <motion.li
                    key={`sk-${i}`}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                    animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    className="rounded-xl border p-4"
                    style={{ borderColor: `${ISP.navy}22`, backgroundColor: ISP_TINT.navy }}
                    tabIndex={-1}
                    aria-label={`Loading item ${i + 1}`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="space-y-2 w-2/3">
                        <div className="h-4 w-40 rounded bg-black/10" />
                        <div className="h-3 w-64 rounded bg-black/10" />
                      </div>
                      <div className="h-6 w-20 rounded bg-black/10" />
                    </div>
                  </motion.li>
                ))}
              </ul>
            )}
          </AnimatePresence>

          {/* Results */}
          {!loading && hasItems && (
            <ul
              className="space-y-3"
              aria-live="polite"
              aria-relevant="additions"
            >
              {top5.map((it, idx) => {
                const tone = rankToneByIndex(idx, top5.length);
                const school = displaySchool(it);
                const program = displayProgram(it);
                const n = normalizeExplain(it, moneyFmt);
                const key = (it as any).program_id ?? `${school}—${program ?? ""}`;

                const gpaLine = formatGPA(n.gpaYou, n.gpaReq);

                const link = typeof n.link === "string" ? n.link : null;
                const safeLink = link ? isSafeHttpUrl(link) : null;

                return (
                  <motion.li
                    key={`${key}-${idx}`}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                    animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    className="rounded-xl border p-4 focus:outline-none focus:ring-2 focus:ring-offset-2"
                    style={{ borderColor: `${ISP.navy}22`, backgroundColor: ISP_TINT.blue }}
                    tabIndex={0}
                    ref={idx === 0 ? firstItemRef : undefined}
                    aria-label={`${school}${program ? `, ${program}` : ""}. ${tone.label}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-base font-semibold">
                          <RankBadge index={idx} total={top5.length} />
                          <span>{school}</span>
                        </div>
                        {program && <div className="text-sm opacity-80">{program}</div>}
                      </div>
                      <ToneBadge
                        tone={tone.tone as any}
                        title={tone.label}
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {n.intakeText && <Chip icon={<Calendar className="size-4 opacity-70" />}>{n.intakeText}</Chip>}
                      {gpaLine && <Chip icon={<GraduationCap className="size-4 opacity-70" />}>{gpaLine}</Chip>}
                      {n.appFee && <Chip icon={<DollarSign className="size-4 opacity-70" />}>Application fee: {n.appFee}</Chip>}
                      {Array.isArray(n.lenders) && n.lenders.length > 0 && (
                        <Chip icon={<Landmark className="size-4 opacity-70" />}>Lenders: {n.lenders.join(", ")}</Chip>
                      )}
                      {n.yearlyCost != null && n.yearlyCost > 0 && (
                        <Chip icon={<DollarSign className="size-4 opacity-70" />}>Yearly cost: {moneyFmt.format(n.yearlyCost)}</Chip>
                      )}
                      {!n.intakeText && !gpaLine && !n.appFee && (!n.lenders || n.lenders.length === 0) && n.reasonChips?.length > 0 &&
                        n.reasonChips.slice(0, 6).map((r: string, i: number) => (
                          <Chip key={i}>{r}</Chip>
                        ))}
                    </div>

                    {safeLink && (
                      <div className="mt-3 flex justify-end">
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="rounded-xl"
                          style={{ borderColor: ISP.navy, color: ISP.navy }}
                        >
                          <a
                            href={safeLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Open program page in a new tab"
                          >
                            Program page <ChevronRight className="ml-1 size-4" aria-hidden="true" />
                          </a>
                        </Button>
                      </div>
                    )}
                  </motion.li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Live region for global status updates (optional) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true" />
    </div>
  );
}

export default memo(Top5Mini);
