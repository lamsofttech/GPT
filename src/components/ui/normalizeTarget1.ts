// src/ui/normalizeTarget1.ts
import type React from "react";

export type TargetedDTO = {
  school: string;
  program: string | null;
  link: string | null;
  matchPct: number;
  reasons: string[];
  gpaLine?: string | null;
  intakeLine?: string | null;
};

const get = (o: any, p: string) => p.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);
const pick = (srcs: any[], paths: string[]) => {
  for (const s of srcs) for (const p of paths) {
    const v = get(s, p);
    if (v !== undefined && v !== null && String(v).trim?.() !== "") return v;
  }
  return null;
};

const asNum = (v: any): number | null => {
  if (typeof v === "number" && isFinite(v)) return v;
  if (v == null) return null;
  const n = parseFloat(String(v).replace(/[^\d.-]/g, ""));
  return isFinite(n) ? n : null;
};

function formatIntake(rawIntake: any, rawDeadline: any): string | null {
  const end = (x: any) => Array.isArray(x) ? (x[1] ?? x[0]) : (typeof x === "string" ? x : null);
  if (rawIntake && typeof rawIntake === "object") {
    const s = end(rawIntake.spring), f = end(rawIntake.fall);
    if (s) return `Intake window — Spring deadline: ${s}`;
    if (f) return `Intake window — Fall deadline: ${f}`;
  }
  if (rawDeadline && typeof rawDeadline === "object") {
    const s = end(rawDeadline.spring), f = end(rawDeadline.fall);
    if (s) return `Intake window — Spring deadline: ${s}`;
    if (f) return `Intake window — Fall deadline: ${f}`;
  }
  if (typeof rawIntake === "string" && rawIntake) return `Intake: ${rawIntake}`;
  if (typeof rawDeadline === "string" && rawDeadline) return `Deadline: ${rawDeadline}`;
  return null;
}

function formatGpa(actual: number | null, req: number | null): string | null {
  if (actual == null && req == null) return null;
  const a = actual != null ? actual.toFixed(2) : "—";
  const r = req != null ? req.toFixed(2) : "—";
  let suf = "";
  if (actual != null && req != null) suf = actual + 1e-9 >= req ? " (meets)" : " (below)";
  return `GPA: ${a} vs required ${r}${suf}`;
}

export function normalizeTargeted(item: any): TargetedDTO {
  const meta = item?.meta ?? {};
  const ex = item?.explain ?? {};

  const school = String(
    pick([item, meta, ex], ["school", "school_name", "meta.school", "meta.school_name"]) || "—"
  );

  const program = pick([item, meta, ex], ["program", "program_name", "degree", "meta.program", "meta.program_name"]) ?? null;
  const link = pick([item, meta, item?.links], ["links.program", "link", "meta.links.program"]) ?? null;
  const fit = asNum(item?._fit) ?? asNum(item?.score) ?? 0;
  const matchPct = Math.round(Math.max(0, Math.min(1, fit)) * 100);
  const reasons: string[] = Array.isArray(item?.reasons) ? item.reasons.slice(0, 6) : [];

  const intake = formatIntake(
    pick([item, meta, ex], ["intake", "intake_window", "admission.intake", "application.intake"]),
    pick([item, meta, ex], ["deadline", "application_deadline", "admission.deadline", "application.deadline", "deadlines"])
  );

  const gpaReq = asNum(pick([meta, item], ["gpa.required", "min_gpa", "meta.min_gpa", "requirements.gpa", "gpa.min"]));
  const gpaActual = asNum(pick([meta, item, ex, item?.profile, ex?.profile, item?.student], [
    "gpa.actual",
    "student_gpa_used",
    "your_gpa",
    "gpa.yours",
    "profile.gpa",
    "student.gpa",
  ]));

  return {
    school,
    program,
    link,
    matchPct,
    reasons,
    gpaLine: formatGpa(gpaActual, gpaReq),
    intakeLine: intake,
  };
}
