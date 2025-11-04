// src/lib/useLenders.ts
import { useEffect, useMemo, useState } from "react";
import { getBestLendersForStudent } from "./fundingApi";

export type FundingOption = {
  name: string;
  rank: number;
  color?: string;
};

type UseLendersArgs = {
  schoolId?: number | string | null;
  programId?: number | string | null;
  appId?: number | string | null;
  schoolName?: string;
  programName?: string;
  countryIso?: string;
};

// Your required blue fallback
const FALLBACK_LENDERS: FundingOption[] = [
  { name: "prodigy", rank: 1, color: "blue" },
  { name: "mpower", rank: 2, color: "blue" },
  { name: "sallie", rank: 3, color: "blue" },
  { name: "isp", rank: 4, color: "blue" },
  { name: "bank", rank: 9, color: "blue" },
  { name: "sponsor", rank: 9, color: "blue" },
];

// Coerce any API shape into FundingOption[]
function normalizeToArray(input: unknown): FundingOption[] {
  // Already an array of objects with name/rank?
  if (Array.isArray(input)) {
    return input
      .filter(Boolean)
      .map((x: any) => ({
        name: String(x?.name ?? x?.id ?? ""),
        rank: Number(x?.rank ?? x?.score ?? 999),
        color: x?.color,
      }))
      .filter((x) => x.name);
  }

  // Object map like {"mpower":2,"isp":4,...}
  if (input && typeof input === "object") {
    const entries = Object.entries(input as Record<string, number>);
    return entries
      .map(([name, rank]) => ({
        name,
        rank: Number(rank),
      }))
      .sort((a, b) => a.rank - b.rank);
  }

  // Anything else -> empty
  return [];
}

export function useLenders(args: UseLendersArgs) {
  const [lenders, setLenders] = useState<FundingOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setErr] = useState<string | null>(null);
  const [fromFallback, setFromFallback] = useState(false);

  const key = useMemo(() => JSON.stringify(args), [args]);

  useEffect(() => {
    let dead = false;
    setLoading(true);
    setErr(null);
    setFromFallback(false);

    getBestLendersForStudent(args)
      .then((raw) => {
        if (dead) return;
        const arr = normalizeToArray(raw);
        if (arr.length) {
          setLenders(arr);
        } else {
          setLenders(FALLBACK_LENDERS);
          setFromFallback(true);
          setErr("Using default lender list (empty or invalid API response)");
        }
      })
      .catch(() => {
        if (dead) return;
        setLenders(FALLBACK_LENDERS); // Blue fallback
        setFromFallback(true);
        setErr("Using default lender list (API failed)");
      })
      .finally(() => {
        if (!dead) setLoading(false);
      });

    return () => {
      dead = true;
    };
  }, [key]);

  return { lenders, loading, error: error, fromFallback };
}
