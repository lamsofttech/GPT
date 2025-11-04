import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

export type ScoreItem = {
  school: string;
  program: string;
  score: number;      // 0..1
  reasons?: string[]; // optional
};

export default function ScorePop({
  data,
  onClose,
  title = "Top-5 Scores",
}: {
  data: ScoreItem[];
  onClose: () => void;
  title?: string;
}) {
  const rows = (data || [])
    .map((d) => ({
      label: short(`${d.school} — ${d.program}`, 48),
      score100: Math.round((d.score ?? 0) * 100),
      reasons: (d.reasons || []).slice(0, 2),
    }))
    .sort((a, b) => b.score100 - a.score100);

  return (
    <div className="ai-modal-mask" role="dialog" aria-modal="true" aria-label="Scores">
      <div className="ai-modal" style={{ maxWidth: 900 }}>
        <div className="ai-modal-head">
          <div className="h6 m-0" style={{ fontWeight: 800, color: "var(--ai-navy)" }}>
            {title}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-sm btn-light" onClick={onClose}>✖</button>
          </div>
        </div>

        <div className="ai-modal-body" style={{ display: "grid", gap: 16 }}>
          {/* Chart */}
          <div style={{ width: "100%", height: 260 }}>
            <ResponsiveContainer>
              <BarChart
                data={rows}
                layout="vertical"
                margin={{ top: 6, right: 16, left: 10, bottom: 6 }}
              >
                <CartesianGrid horizontal={false} stroke="#e5e7eb" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={260}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip />
                <Bar dataKey="score100" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Compact reasons list */}
          <div className="rounded-xl border border-slate-200 p-3">
            <div className="text-xs text-slate-600 mb-2">Top reasons (per program)</div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {rows.map((r, i) => (
                <li key={i} style={{ marginBottom: 6 }}>
                  <span className="font-semibold">{r.label}</span>
                  <span className="text-slate-500"> — {r.score100}/100</span>
                  {r.reasons?.length ? (
                    <span className="text-slate-600">
                      {" · "}
                      {r.reasons.join(", ")}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function short(s: string, max = 40) {
  if (!s) return "";
  return s.length <= max ? s : s.slice(0, max - 1) + "…";
}
