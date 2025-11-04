import React from "react";
import { truthy } from "../lib/utils";


type LenderTierRaw =
    | string[]
    | Record<string, any>
    | Array<{ name?: string; provider?: string; tier?: string; level?: string; rank?: string }>;


export function normalizeFundingOptions(fin?: any): string[] {
    if (!fin) return [];
    const out: string[] = [];
    const raw: LenderTierRaw | undefined = fin?.lender_tiers_raw;


    if (Array.isArray(raw)) {
        raw.forEach((v) => {
            if (typeof v === "string") out.push(v);
            else if (v && typeof v === "object") {
                const nm = (v.name || v.provider || "").toString().trim();
                const tr = (v.tier || v.level || v.rank || "").toString().trim();
                if (nm && tr) out.push(`${nm} — ${tr}`);
                else if (nm) out.push(nm);
            }
        });
    } else if (raw && typeof raw === "object") {
        for (const [tier, list] of Object.entries(raw)) {
            if (Array.isArray(list)) {
                list.forEach((nm) => {
                    if (typeof nm === "string") out.push(`${nm} — ${tier}`);
                    else if (nm && typeof nm === "object") {
                        const name = (nm.name || nm.provider || "").toString().trim();
                        out.push(name ? `${name} — ${tier}` : tier);
                    }
                });
            } else if (typeof list === "string") {
                out.push(`${list} — ${tier}`);
            }
        }
    }


    if (truthy(fin?.partner_school)) out.push("Partner school — better financing odds");
    if (truthy(fin?.cosigner_available)) out.push("Cosigner available");
    if (truthy(fin?.sponsor_available)) out.push("Sponsor available");


    return Array.from(new Set(out.filter(Boolean)));
}


export default function FundingChips({ fin }: { fin?: any }) {
    const items = normalizeFundingOptions(fin);
    if (!items.length) return null;
    return (
        <div className="funding-wrap" style={{ marginTop: 8 }}>
            <div className="funding-title">💰 Funding options</div>
            <div className="funding-grid">
                {items.map((txt, i) => (
                    <span key={i} className="funding-chip" title={txt}>{txt}</span>
                ))}
            </div>
        </div>
    );
}