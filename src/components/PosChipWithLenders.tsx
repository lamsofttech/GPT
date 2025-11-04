// src/components/PosChipWithLenders.tsx
import React, { useMemo } from "react";
import { useLenders } from "../lib/useLenders";
import type { FundingOption } from "../lib/useLenders";

type Props = {
  className?: string;
  schoolId?: number | string | null;
  programId?: number | string | null;
  appId?: number | string | null;
  schoolName?: string;
  programName?: string;
  countryIso?: string;
  showInlineBracket?: boolean;
  inlineMax?: number;
};

export default function PosChipWithLenders({
  className,
  schoolId,
  programId,
  appId,
  schoolName,
  programName,
  countryIso,
  showInlineBracket = true,
  inlineMax = 3,
}: Props) {
  const { lenders, loading, error } = useLenders({
    schoolId,
    programId,
    appId,
    schoolName,
    programName,
    countryIso,
  });

  const inline = useMemo(() => {
    if (!showInlineBracket) return null;
    if (loading) return "(loading…)";

    // If no lenders, keep old behavior
    if (!lenders || lenders.length === 0) {
      return error ? "(API failed)" : null;
    }

    const names = lenders.map((x: FundingOption) => x.name).filter(Boolean);
    const head = names.slice(0, inlineMax).join(", ");
    const more = names.length > inlineMax ? "…" : "";

    return `(${head}${more})`;
  }, [lenders, loading, error, showInlineBracket, inlineMax]);

  const isFallbackBlue = lenders?.length > 0 && lenders[0].color === "blue";

  return (
    <span
      className={`lender-inline ${className || ""} ${
        isFallbackBlue ? "lender-fallback" : ""
      }`.trim()}
      title={isFallbackBlue ? "Showing fallback lenders" : undefined}
    >
      {inline}
    </span>
  );
}
