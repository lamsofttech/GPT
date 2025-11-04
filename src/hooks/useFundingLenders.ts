// src/hooks/useFundingLenders.ts
import { useEffect, useMemo, useState } from "react";

export type FundingOption = { code: string; display: string };
export type FundingData = {
  lenders: FundingOption[];
  funding: { available: boolean; lenders: FundingOption[]; notes: string };
};

const FUNDING_API_URL =
  "https://finsapdev.qhtestingserver.com/login/main/APIs/student_management/loan/fetch_funding_lenders.php";

/**
 * Calls advisory endpoint when (schoolId, programId, appId) are all present.
 * Returns { data, loading, err }.
 */
export function useFundingLenders(
  schoolId?: string | number | null,
  programId?: string | number | null,
  appId?: string | number | null
) {
  const depsKey = useMemo(
    () =>
      JSON.stringify({
        schoolId: schoolId ?? "",
        programId: programId ?? "",
        appId: appId ?? "",
      }),
    [schoolId, programId, appId]
  );

  const [data, setData] = useState<FundingData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    // Bail out until we have all three IDs
    if (!schoolId || !programId || !appId) {
      setData(null);
      setErr(null);
      setLoading(false);
      return;
    }

    let dead = false;

    async function run() {
      setLoading(true);
      setErr(null);
      setData(null);
      try {
        const body = new URLSearchParams();
        body.set("advisory", "1");
        body.set("school", String(schoolId));
        body.set("program_id", String(programId));
        body.set("app_id", String(appId));

        const res = await fetch(FUNDING_API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          credentials: "include",
          body,
        });

        if (!res.ok) throw new Error(`Funding API error: ${res.status}`);
        const j = (await res.json()) as FundingData;

        if (!dead) setData(j);
      } catch (e: any) {
        if (!dead) setErr(e?.message || String(e));
      } finally {
        if (!dead) setLoading(false);
      }
    }

    run();
    return () => {
      dead = true;
    };
  }, [depsKey]);

  return { data, loading, err };
}
