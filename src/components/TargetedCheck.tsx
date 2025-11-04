import React from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Link2, ExternalLink, X, Target as TargetIcon, Info } from "lucide-react";

/* shadcn-ui */
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";
import { Separator } from "./ui/separator";

/* project types & utils */
import type { Top5UI, Explain } from "@/lib/types";
import { clamp01 } from "@/lib/utils";

/* ---------------- Theme (International Scholars palette → CSS vars) ---------------- */
const ISP = {
  navy: "#1F5B87",
  blue: "#1E86C8",
  green: "#3CA26B",
  accent: "#F39A2E",
  dark: "#2E2E2E",
  white: "#FFFFFF",
};
const ISP_TINTS = {
  navy: "#1F5B8715",
  blue: "#1E86C81A",
  green: "#3CA26B1A",
  accent: "#F39A2E33",
};

/* ---------- local helpers (no external deps) ---------- */
function money(value?: number | string | null): string {
  if (value == null || value === "" || isNaN(Number(value))) return "—";
  try {
    return Number(value).toLocaleString(undefined, {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    });
  } catch {
    return `$${Number(value).toLocaleString()}`;
  }
}

function absLikelihoodFromFitLocal(f01: number) {
  const x = clamp01(f01);
  if (x >= 0.75) return { label: "Very likely", tone: "very" as const, emoji: "🔥" };
  if (x >= 0.55) return { label: "Likely", tone: "likely" as const, emoji: "✅" };
  return { label: "Fairly likely", tone: "fair" as const, emoji: "🟡" };
}

/* --------------------------- Component --------------------------- */

type Props = {
  /** Single targeted result to render */
  item: Top5UI;
  /** Student email (reserved for future actions) */
  email?: string;
  /** Clear action from parent */
  onClear?: () => void;
};

export default function TargetedCheck({ item, email, onClear }: Props) {
  const reduced = useReducedMotion();

  const fit = clamp01(item._fit ?? item.score ?? 0);
  const lh = absLikelihoodFromFitLocal(fit);
  const ex: Explain | undefined = item.explain as any;

  // memoized derived lists (stable keys by string value)
  const positives = React.useMemo(() => {
    const arr = (Array.isArray(ex?.positives) ? ex?.positives : item.reasons) ?? [];
    return (arr as string[]).filter(Boolean).slice(0, 6);
  }, [ex?.positives, item.reasons]);

  const riskItems = React.useMemo(() => {
    const arr = (ex?.risks ?? []) as string[];
    return arr.filter(Boolean).slice(0, 3);
  }, [ex?.risks]);

  const because = React.useMemo(() => ((ex?.because_you ?? []) as string[]).filter(Boolean), [ex?.because_you]);

  const fin = ex?.evidence?.finance;
  const exam = ex?.evidence?.exam_gate;

  const titleId = React.useId();

  return (
    <TooltipProvider>
      <AnimatePresence mode="popLayout">
        <motion.section
          aria-labelledby={titleId}
          initial={reduced ? false : { opacity: 0, y: 6, scale: 0.995 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.995 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
        >
          <Card
            className="supports-[backdrop-filter]:bg-background/70 backdrop-blur rounded-2xl shadow-sm border"
            style={{
              // expose palette as CSS vars so themes/dark-mode can override at the Card boundary
              // @ts-ignore
              "--isp-navy": ISP.navy,
              "--isp-blue": ISP.blue,
              "--isp-green": ISP.green,
              "--isp-accent": ISP.accent,
              "--tint-navy": ISP_TINTS.navy,
              "--tint-blue": ISP_TINTS.blue,
              "--tint-green": ISP_TINTS.green,
              "--tint-accent": ISP_TINTS.accent,
              borderColor: `${ISP.navy}40`,
            }}
          >
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="rounded-xl border text-[color:var(--isp-navy)] bg-[var(--tint-navy)] border-[color:var(--isp-navy)]">
                    <TargetIcon className="mr-1 size-3" aria-hidden />
                    Targeted School Check
                  </Badge>
                  <Badge className="rounded-xl text-white"
                    style={{ background: `linear-gradient(135deg, ${ISP.navy}, ${ISP.blue})` }}>
                    AI Targeted Mode
                  </Badge>
                </div>

                <div className="flex items-center gap-2">
                  {item.link && (
                    <Button asChild size="sm" className="rounded-xl">
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Open program page (opens in a new tab)"
                      >
                        <Link2 className="mr-1 size-4" aria-hidden />
                        Program page
                        <ExternalLink className="ml-1 size-4" aria-hidden />
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </Button>
                  )}

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="sm" onClick={onClear} aria-label="Clear result" title="Clear result">
                        <X className="size-4" aria-hidden />
                        <span className="sr-only">Clear result</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Clear result</TooltipContent>
                  </Tooltip>
                </div>
              </div>

              <CardTitle id={titleId} className="text-base mt-2">
                <span className="font-semibold" title={item.school}>{short(item.school, 60)}</span>
                <span className="opacity-70" title={item.program}> — {short(item.program, 80)}</span>
              </CardTitle>

              <CardDescription className="text-xs">
                Quick, qualitative view that keeps raw numbers hidden while preserving relative strength.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* likelihood pill + strength bar */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <LikelihoodPill tone={lh.tone} label={lh.label} emoji={lh.emoji} />
                  <Badge variant="outline" className="rounded-xl border text-[color:var(--isp-navy)] bg-[var(--tint-blue)] border-[color:var(--isp-blue)]">
                    <Info className="mr-1 size-3" aria-hidden /> Blackbox
                  </Badge>
                </div>
                <StrengthBar v01={fit} />
              </div>

              {/* Because-you */}
              {!!because.length && (
                <p className="text-sm">
                  <em>Because you</em> {because.join("; ")}.
                </p>
              )}

              {/* Highlights / Risks as real lists */}
              {(positives.length || riskItems.length) ? (
                <div className="space-y-2">
                  {positives.length ? (
                    <div>
                      <h3 className="sr-only">Highlights</h3>
                      <ul role="list" className="flex flex-wrap gap-2">
                        {positives.map((r) => (
                          <li key={`p-${r}`}>
                            <Badge
                              variant="secondary"
                              className="rounded-xl bg-[var(--tint-green)] text-[color:var(--isp-dark)]"
                              title={r}
                            >
                              {short(r, 40)}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {riskItems.length ? (
                    <div>
                      <h3 className="sr-only">Risks</h3>
                      <ul role="list" className="flex flex-wrap gap-2">
                        {riskItems.map((r) => (
                          <li key={`r-${r}`}>
                            <Badge
                              variant="outline"
                              className="rounded-xl border bg-[var(--tint-accent)] border-[color:var(--isp-accent)] text-[#7c2d12]"
                              title={r}
                            >
                              {short(r, 40)}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm opacity-60">No highlights provided.</p>
              )}

              {/* Evidence */}
              <div className="grid grid-cols-1 gap-3">
                {fin && (
                  <details>
                    <summary className="cursor-pointer rounded px-2 py-1 bg-[var(--tint-navy)] text-[color:var(--isp-navy)]">
                      💸 Finance & logistics
                    </summary>
                    <ul className="ml-4 list-disc text-sm">
                      <li>Annual tuition (est.): <strong>{money(fin.yearly_fee)}</strong></li>
                      <li>Your budget: <strong>{money(fin.budget_usd)}</strong></li>
                      {typeof fin.app_cost === "string" && fin.app_cost.toLowerCase().includes("waived") ? (
                        <li>Application fee: <strong>Waived</strong></li>
                      ) : (
                        <li>Application fee: <strong>{fin.app_cost ?? "—"}</strong></li>
                      )}
                      {Array.isArray(fin.reasons) && fin.reasons.length ? (
                        <li>Notes: {fin.reasons.join("; ")}</li>
                      ) : null}
                      {fin.partner_school ? <li>Partner school: yes</li> : null}
                      {fin.cosigner_available ? <li>Cosigner available</li> : null}
                      {fin.sponsor_available ? <li>Sponsor available</li> : null}
                    </ul>
                  </details>
                )}

                {exam && (
                  <details>
                    <summary className="cursor-pointer rounded px-2 py-1 bg-[var(--tint-blue)] text-[color:var(--isp-navy)]">
                      🧪 Exams & gates
                    </summary>
                    <ul className="ml-4 list-disc text-sm">
                      <li>Gate status: <strong>{exam.passed ? "OK" : "Action needed"}</strong></li>
                      {exam.gre_required ? <li>GRE required — status: <em>{exam.gre_status || "unknown"}</em></li> : null}
                      {exam.gmat_required ? <li>GMAT required — status: <em>{exam.gmat_status || "unknown"}</em></li> : null}
                    </ul>
                  </details>
                )}

                {ex?.suggestions?.length ? (
                  <details open>
                    <summary className="cursor-pointer rounded px-2 py-1 bg-[var(--tint-green)] text-[color:var(--isp-dark)]">
                      🛠 Next best moves
                    </summary>
                    <ul className="ml-4 list-disc text-sm">
                      {ex.suggestions.map((s, i) => <li key={`s-${i}`}>{s}</li>)}
                    </ul>
                  </details>
                ) : null}
              </div>

              <Separator className="my-1 bg-[color:var(--isp-navy)]/20" />

              <div className="flex items-center justify-end">
                {item.link && (
                  <Button asChild variant="outline" size="sm" className="rounded-xl border text-[color:var(--isp-navy)] border-[color:var(--isp-navy)]">
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open program page (opens in a new tab)"
                    >
                      Program page ↗
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.section>
      </AnimatePresence>
    </TooltipProvider>
  );
}

/* --- subcomponents --- */

function LikelihoodPill({ tone, label, emoji }: { tone: "very" | "likely" | "fair"; label: string; emoji: string }) {
  // kept single gradient to minimize paint cost; other badges use solid tints
  const style: React.CSSProperties =
    tone === "very"
      ? { background: `linear-gradient(90deg, ${ISP_TINTS.green}, ${ISP_TINTS.blue})`, color: ISP.navy, boxShadow: "0 0 0 2px rgba(30,134,200,.06) inset", border: `1px solid ${ISP.blue}44` }
      : tone === "likely"
        ? { background: `linear-gradient(90deg, ${ISP_TINTS.blue}, ${ISP_TINTS.navy})`, color: ISP.navy, boxShadow: "0 0 0 2px rgba(31,91,135,.06) inset", border: `1px solid ${ISP.blue}55` }
        : { background: `linear-gradient(90deg, ${ISP_TINTS.accent}, #fff6e6)`, color: "#7c2d12", boxShadow: "0 0 0 2px rgba(243,154,46,.08) inset", border: `1px solid ${ISP.accent}66` };

  return (
    <span className="badge rounded-xl px-3 py-1" style={style}>
      {emoji} {label}
    </span>
  );
}

function StrengthBar({ v01, label = "Relative strength" }: { v01: number; label?: string }) {
  const P = Math.round(clamp01(v01) * 100);
  const desc = P >= 75 ? "very likely" : P >= 55 ? "likely" : "fairly likely";
  const barBg = `linear-gradient(90deg, ${ISP.navy}, ${ISP.blue} 50%, ${ISP.green})`;
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={P}
        aria-valuetext={`${P} percent, ${desc}`}
        className="w-36 h-2 rounded-full relative overflow-hidden bg-[var(--tint-navy)]"
      >
        <div
          className="absolute left-0 top-0 h-full rounded-full transition-[width] duration-500"
          style={{ width: `${P}%`, background: barBg }}
        />
      </div>
      <span className="text-xs tabular-nums text-neutral-600">{P}%</span>
    </div>
  );
}

/* --- tiny utils kept local to avoid external deps --- */
const short = (s?: string, n = 100) => (s && s.length > n ? s.slice(0, n) + "…" : s || "");
