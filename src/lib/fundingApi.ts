// src/lib/fundingApi.ts
import type { FundingOption } from "./useLenders";

type Args = {
  schoolId?: number | string | null;
  programId?: number | string | null;
  appId?: number | string | null;
  schoolName?: string;
  programName?: string;
  countryIso?: string;
};

// Read from env; if missing, we’ll intentionally throw to trigger fallback
const BASE = import.meta.env.VITE_FUNDING_API_URL; // e.g. https://your-api.example.com

export async function getBestLendersForStudent(payload: Args): Promise<FundingOption[] | Record<string, number>> {
  // If you run locally without a backend, this relative URL 404s.
  // We try absolute first (env), else relative as a last resort.
  const url = BASE
    ? `${BASE.replace(/\/$/, "")}/funding/best-lenders`
    : `/api/funding/best-lenders`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload ?? {}),
    });

    if (!res.ok) {
      // Force catch to activate fallback in hook
      throw new Error(`HTTP ${res.status}`);
    }

    // Could be array [{name,rank}] or object {"mpower":2,...}
    return await res.json();
  } catch (e) {
    // Re-throw so the hook uses the blue fallback
    throw e;
  }
}
