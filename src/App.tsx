import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import DOMPurify from "dompurify";

/** 🔄 Unified killer UI stylesheet */
import "./styles/isp-gpt-ui.css";

import logo from "./assets/scholars.png";
import Top5Mini from "./components/Top5Mini";
import ComparativeAI from "./components/ComparativeAI";
const StudentProfileCard = React.lazy(() => import("./components/StudentProfileCard"));

/* ⬇️ modular targeted components */
import TargetedControls from "./components/TargetedControls";
import TargetedCheck from "./components/TargetedCheck";

/* ⬇️ NEW: General model import */
import Generalmodel, {
  type FilterOptions as GeneralFilterOptions,
  type SchoolRecord as GeneralSchoolRecord,
} from "./components/Generalmodel";

import { sendSmart, fetchTop5ByEmail, checkSchoolProgram, checkSchoolByUrl } from "./lib/api";
import { useSchools } from "./hooks/useSchools";
import { clamp01, esc, rowToUI, isHttpUrl } from "./lib/utils";
import type { ChatMsg, Top5UI } from "./lib/types";

const REPORT_URL = (import.meta.env.VITE_REPORT_URL as string) || "generate_report.php";
const DEFAULT_STUDENT_EMAIL = (import.meta.env.VITE_STUDENT_EMAIL as string) || "";
const DEFAULT_INTAKE = (import.meta.env.VITE_INTAKE as string) || "";

/* -------------------------
   Tiny Toasts (in-file)
------------------------- */
type Toast = { id: string; title?: string; msg: string; tone?: "info" | "success" | "warning" | "error" };
const useToasts = () => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  function push(t: Omit<Toast, "id">) {
    const id = crypto.randomUUID();
    setToasts((xs) => [...xs, { id, ...t }]);
    setTimeout(() => setToasts((xs) => xs.filter((y) => y.id !== id)), 4500);
  }
  function remove(id: string) {
    setToasts((xs) => xs.filter((t) => t.id !== id));
  }
  return { toasts, push, remove };
};

function ToastHub({ items, onClose }: { items: Toast[]; onClose: (id: string) => void }) {
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="ai-toast-hub"
      style={{ position: "fixed", right: 16, bottom: 16, display: "grid", gap: 8, zIndex: 9999 }}
    >
      {items.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`ai-toast ai-toast--${t.tone || "info"}`}
          style={{
            minWidth: 280,
            maxWidth: 420,
            background: "var(--ai-surface, #1f2937)",
            color: "var(--ai-fg, #fff)",
            borderRadius: 12,
            padding: "12px 14px",
            boxShadow: "0 8px 30px rgba(0,0,0,.25)",
          }}
        >
          <div style={{ display: "flex", gap: 10, alignItems: "start" }}>
            <div aria-hidden>🔔</div>
            <div style={{ flex: 1 }}>
              {t.title ? <div style={{ fontWeight: 600, marginBottom: 2 }}>{t.title}</div> : null}
              <div>{t.msg}</div>
            </div>
            <button
              className="ai-icon-btn"
              aria-label="Dismiss notification"
              onClick={() => onClose(t.id)}
              style={{ background: "transparent", border: "none", fontSize: 16, lineHeight: 1, cursor: "pointer" }}
            >
              ✖
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* -------------------------
   Focus trap (no deps)
------------------------- */
function useFocusTrap(active: boolean, containerRef: React.RefObject<HTMLElement>, returnTo?: React.RefObject<HTMLElement | null>) {
  const lastFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (active) {
      lastFocused.current = (document.activeElement as HTMLElement) || null;
      document.getElementById("app-shell")?.setAttribute("inert", "true");
      document.getElementById("app-shell")?.setAttribute("aria-hidden", "true");
    } else {
      document.getElementById("app-shell")?.removeAttribute("inert");
      document.getElementById("app-shell")?.removeAttribute("aria-hidden");
      (returnTo?.current as HTMLElement | null)?.focus?.();
      lastFocused.current?.focus?.();
    }
  }, [active]);

  useEffect(() => {
    if (!active) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Tab") return;
      const root = containerRef.current;
      if (!root) return;
      const focusables = root.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      const list = Array.from(focusables).filter((el) => !el.hasAttribute("disabled"));
      if (list.length === 0) return;
      const first = list[0];
      const last = list[list.length - 1];
      const isShift = e.shiftKey;
      const cur = document.activeElement as HTMLElement;
      if (!isShift && cur === last) { e.preventDefault(); first.focus(); }
      else if (isShift && cur === first) { e.preventDefault(); last.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [active, containerRef]);
}

/* -------------------------
   Utilities
------------------------- */
function sanitize(html: string) {
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
function stripHtmlToText(html: string) {
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return tmp.textContent || tmp.innerText || "";
}

/* ============================================
   Rich formatting helpers (title + bulletize)
   ============================================ */
function extractTitleFromText(t: string) {
  const s = t.replace(/\s+/g, " ").trim();
  if (!s) return "Response";
  const firstPara = s.split(/\n{2,}/)[0];
  const firstSentence = firstPara.split(/(?<=[.!?])\s+/)[0];
  const title = firstSentence.length <= 90 ? firstSentence : firstPara.slice(0, 88) + "…";
  try {
    return title
      .replace(/\b(\w)(\w*)/g, (m, a, b) => (m.toUpperCase() === m ? m : a.toUpperCase() + b.toLowerCase()))
      .replace(/\b(Of|And|Or|For|To|In|On|At|A|An|The)\b/g, (x) => x.toLowerCase());
  } catch { return title; }
}
function looksLikeHtml(s: string) { return /<\w+[\s\S]*>/m.test(s); }
function hasHeadingTag(s: string) { return /<(h1|h2|h3)[^>]*>/i.test(s); }
function hasListTag(s: string) { return /<\/(ul|ol)>/i.test(s); }
function normalizeLines(s: string) {
  return s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
function ensureRichFormatting(input: string) {
  const raw = normalizeLines(input);
  if (looksLikeHtml(raw) && (hasHeadingTag(raw) || hasListTag(raw))) {
    return `<section class="ai-resp">${raw}</section>`;
  }
  const text = raw.replace(/<[^>]+>/g, "").trim();
  const [firstBlock, ...rest] = text.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean);
  const title = extractTitleFromText(firstBlock || text);

  const bulletSource = rest.length ? rest.join("\n\n") : text.replace(firstBlock || "", "").trim();
  const lines = bulletSource
    ? bulletSource
      .split(/\n+/)
      .flatMap((ln) => ln.split(/(?<=[.!?])\s+(?=[A-Z0-9\-•])/))
      .map((x) => x.replace(/^[-–—•\s]+/, "").trim())
      .filter((x) => x.length > 0)
    : [];

  if (lines.length < 2) {
    return `<section class="ai-resp">
      <h3 class="ai-resp__title">${esc(title)}</h3>
      <p class="ai-resp__para">${esc(text)}</p>
    </section>`;
  }

  const items = lines.map((li) => `<li>${esc(li)}</li>`).join("\n");
  return `<section class="ai-resp">
    <h3 class="ai-resp__title">${esc(title)}</h3>
    <ul class="ai-resp__list">${items}</ul>
  </section>`;
}

type Theme = "light" | "dark";

export default function App() {
  // Toasts
  const toast = useToasts();

  /* THEME: persisted light/dark with <html data-theme="..."> */
  const THEME_KEY = "isp-theme";
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof window === "undefined") return "light";
    const stored = localStorage.getItem(THEME_KEY) as Theme | null;
    if (stored === "light" || stored === "dark") return stored;
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    return prefersDark ? "dark" : "light";
  });
  useEffect(() => {
    try { document.documentElement.setAttribute("data-theme", theme); localStorage.setItem(THEME_KEY, theme); } catch { }
  }, [theme]);

  // Tabs + active engine mode
  const [tab, setTab] = useState<"engine" | "knowledge">("engine");

  /* ⬇️ CHANGED: include "general" and make it the default */
  const [mode, setMode] = useState<null | "general" | "targeted" | "predictive" | "comparative">("general");

  // Engine Chooser Modal
  const [showEngineChooser, setShowEngineChooser] = useState(false);
  const firstBtnRef = useRef<HTMLButtonElement | null>(null);
  const openEngineBtnRef = useRef<HTMLButtonElement | null>(null);

  // Ribbon status
  const [connectedText, setConnectedText] = useState("Connected");
  const [statusColor, setStatusColor] = useState("#28A745");

  // Predictive
  const [analyzing, setAnalyzing] = useState(false);
  const [top5, setTop5] = useState<Top5UI[]>([]);
  const [pdfEnabled, setPdfEnabled] = useState(false);

  // Student context (unchanged for Engines)
  const [studentEmail, setStudentEmail] = useState(DEFAULT_STUDENT_EMAIL);
  const [intake, setIntake] = useState(DEFAULT_INTAKE);

  const [profileVisible, setProfileVisible] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem("profileVisible") === "1";
  });
  useEffect(() => { try { localStorage.setItem("profileVisible", profileVisible ? "1" : "0"); } catch { } }, [profileVisible]);

  // Targeted inputs
  const { data: schools, loading: schoolsLoading, err: schoolsErr } = useSchools();
  const [selSchoolId, setSelSchoolId] = useState<number | "">("");
  const [selProgramIdx, setSelProgramIdx] = useState<number | "">("");
  const selectedSchool = useMemo(() => (selSchoolId !== "" ? schools.find((s) => s.id === selSchoolId) : undefined), [schools, selSchoolId]);
  const selectedPrograms = selectedSchool?.programs || [];
  const pickedProgram = typeof selProgramIdx === "number" ? selectedPrograms[selProgramIdx] : undefined;

  const [singleQuery, setSingleQuery] = useState("");
  const [singleResult, setSingleResult] = useState<Top5UI | null>(null);
  const targetingInputsPresent = (typeof selProgramIdx === "number" && Boolean(selSchoolId)) || isHttpUrl(singleQuery);

  useEffect(() => {
    if (selectedSchool && pickedProgram) {
      const q = pickedProgram.url?.trim()?.length ? pickedProgram.url : `${selectedSchool.name} ${pickedProgram.name}`;
      setSingleQuery(q || "");
    }
  }, [selectedSchool, pickedProgram]);

  /* ==========================
     Knowledge Base — Modernized
     ========================== */
  const [chat, setChat] = useState<ChatMsg[]>([
    { id: crypto.randomUUID(), role: "bot", html: sanitize(ensureRichFormatting("Hello! Ask me anything.")) },
  ]);
  const [prompt, setPrompt] = useState("");
  const [typing, setTyping] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [sessionId] = useState<string>(() => {
    const key = "df_session";
    const v = localStorage.getItem(key);
    if (v) return v;
    const nv = crypto.randomUUID();
    localStorage.setItem(key, nv);
    return nv;
  });

  const chatBodyRef = useRef<HTMLDivElement | null>(null);
  const lastMsgRef = useRef<string | null>(null);

  useEffect(() => {
    const last = chat.at(-1)?.id;
    if (last && last !== lastMsgRef.current) {
      lastMsgRef.current = last;
      const el = chatBodyRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    }
  }, [chat]);

  // Welcome — general model (no email/intake; no suffix)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await sendSmart("", sessionId, {} as any);
        if (cancelled) return;
        const html = sanitize(ensureRichFormatting(resp.fulfillmentText || "(Hi there!)"));
        setChat([{ id: crypto.randomUUID(), role: "bot", html }]);
      } catch (e: any) {
        if (!cancelled)
          setChat([{ id: crypto.randomUUID(), role: "bot", html: sanitize(ensureRichFormatting(`Welcome error: ${e?.message || e}`)) }]);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Status light (unchanged)
  useEffect(() => {
    setConnectedText(analyzing ? "Analyzing…" : "Connected");
    setStatusColor(analyzing ? "#F59E0B" : "#28A745");
  }, [analyzing]);

  // Helpers (Engines)
  function clearTop5Results() { setTop5([]); setPdfEnabled(false); }
  function clearTargetedInputs() { setSelSchoolId(""); setSelProgramIdx(""); setSingleQuery(""); setSingleResult(null); }
  const showProfile = tab === "engine" && profileVisible;

  function chooseTargeted() { clearTop5Results(); setMode("targeted"); }
  function choosePredictive() { clearTargetedInputs(); setMode("predictive"); }
  function chooseComparative() { clearTop5Results(); clearTargetedInputs(); setMode("comparative"); }
  function chooseGeneral() { clearTop5Results(); clearTargetedInputs(); setMode("general"); }

  function openEngineChooser() { setMode((m) => m ?? "general"); setShowEngineChooser(true); }

  /* ⬇️ UPDATED: include "general" */
  function startEngine(kind: "predictive" | "targeted" | "comparative" | "general") {
    if (kind === "predictive") choosePredictive();
    if (kind === "targeted") chooseTargeted();
    if (kind === "comparative") chooseComparative();
    if (kind === "general") chooseGeneral();
    setShowEngineChooser(false);
  }

  useEffect(() => { setShowEngineChooser(tab === "engine" && !mode); }, [tab, mode]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (showEngineChooser && e.key === "Escape") setShowEngineChooser(false); }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showEngineChooser]);

  // Predictive (unchanged)
  async function runPredictive() {
    if (!studentEmail) { toast.push({ tone: "warning", title: "Missing email", msg: "Enter a student email to run recommendations." }); return; }
    if (mode !== "predictive") choosePredictive();
    setAnalyzing(true); setPdfEnabled(false);
    try {
      const rows = await fetchTop5ByEmail(studentEmail, 5);
      const mapped: Top5UI[] = rows.map(rowToUI);
      const masters = mapped.filter((x) => /\b(msc\.?|ms\b|mba\b|meng\b|ma\b|mph\b|mps\b|llm\b|mfin\b|macc\b|mis\b|mpp\b|mpa\b|mse\b|master)\b/i.test(x.program));
      const base = masters.length ? masters : mapped;
      base.sort((a, b) => clamp01(b._fit ?? b.score ?? 0) - clamp01(a._fit ?? a.score ?? 0));
      const top = base.slice(0, 5);
      setTop5(top); setPdfEnabled(true);
      if (!top.length) toast.push({ tone: "info", title: "No results", msg: "No recommendations found for this email." });
    } catch (e: any) {
      toast.push({ tone: "error", title: "Predictive run failed", msg: e?.message || String(e) });
    } finally { setAnalyzing(false); }
  }

  // Targeted (unchanged)
  async function runTargeted() {
    if (!studentEmail) { toast.push({ tone: "warning", title: "Missing email", msg: "Enter a student email before running a check." }); return; }
    if (mode !== "targeted") chooseTargeted();
    if (!targetingInputsPresent) { toast.push({ tone: "info", title: "Need an input", msg: "Pick a university + program or paste a program URL to analyze." }); return; }
    if (selectedSchool && !pickedProgram && !isHttpUrl(singleQuery)) {
      toast.push({ tone: "warning", title: "Program not selected", msg: "Select a program for the chosen university or paste a program URL." });
      return;
    }
    const exec = async (fn: () => Promise<any>) => {
      setAnalyzing(true); setSingleResult(null);
      try {
        let res = await fn();
        if (res && typeof res === "object" && Array.isArray(res.data)) res = res.data[0] || null;
        if (!res) { toast.push({ tone: "info", title: "No match", msg: "No matching program found for the chosen input." }); return; }
        const ui: Top5UI = rowToUI(res); setSingleResult(ui);
      } catch (e: any) { toast.push({ tone: "error", title: "Targeted check failed", msg: e?.message || String(e) }); }
      finally { setAnalyzing(false); }
    };
    if (selectedSchool && pickedProgram) { await exec(() => checkSchoolProgram(studentEmail, selectedSchool.name, pickedProgram.name)); return; }
    if (isHttpUrl(singleQuery)) { await exec(() => checkSchoolByUrl(studentEmail, singleQuery.trim())); return; }
  }

  // PDF (unchanged)
  async function downloadPdf() {
    if (!studentEmail) { toast.push({ tone: "warning", title: "Missing email", msg: "Enter a student email to generate a PDF." }); return; }
    try {
      const r = await fetch(`${REPORT_URL}?email=${encodeURIComponent(studentEmail)}`);
      if (!r.ok) throw new Error("PDF generation failed");
      const blob = await r.blob();
      downloadBlob(blob, `Top-5_Programs_${studentEmail}.pdf`);
      toast.push({ tone: "success", title: "PDF ready", msg: "Your report has been downloaded." });
    } catch (e: any) { toast.push({ tone: "error", title: "Download error", msg: e?.message || String(e) }); }
  }

  // ===== Chat submit (with optional text for "Regenerate") =====
  async function submitChat(e?: React.FormEvent, overrideText?: string) {
    if (e) e.preventDefault();
    const q = (overrideText ?? prompt).trim();
    if (!q) return;

    const userMsg: ChatMsg = { id: crypto.randomUUID(), role: "user", html: esc(q) };
    setChat((c) => [...c, userMsg]);
    setPrompt("");
    setTyping(true);

    try {
      const resp = await sendSmart(q, sessionId, {} as any);
      const raw = resp.fulfillmentText || "No response";
      const pretty = ensureRichFormatting(raw);
      const safe = sanitize(pretty);
      setChat((m) => [...m, { id: crypto.randomUUID(), role: "bot", html: safe }]);
    } catch (err: any) {
      const msg = sanitize(ensureRichFormatting("Error: " + (err?.message || String(err))));
      setChat((m) => [...m, { id: crypto.randomUUID(), role: "bot", html: msg }]);
    } finally {
      setTyping(false);
    }
  }

  // Chat actions
  function handleCopy(msgId: string, html: string) {
    const txt = stripHtmlToText(html);
    navigator.clipboard.writeText(txt).then(() => {
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId((id) => (id === msgId ? null : id)), 1200);
    });
  }
  function handleRegenerate() {
    const lastUser = [...chat].reverse().find((m) => m.role === "user");
    if (lastUser) submitChat(undefined, stripHtmlToText(lastUser.html));
  }

  /* ========= General model demo data (replace with real data when ready) ========= */
  const generalOptions: GeneralFilterOptions = useMemo(() => ({
    fields: [
      "Computer & Information Systems",
      "Engineering",
      "Business/Management",
      "ESL & English Language",
      "Health Professions",
    ],
    locations: ["Online", "California", "New York", "Texas", "Florida", "Virginia", "Georgia", "Maryland", "South Dakota"],
    levels: [
      { value: "certificate", label: "Certificate" },
      { value: "associate", label: "Associate / Community" },
      { value: "bachelor", label: "Bachelors / Undergraduate" },
      { value: "master", label: "Masters / Graduate" },
      { value: "doctorate", label: "Doctorate" },
    ],
  }), []);

  const generalData: GeneralSchoolRecord[] = useMemo(() => ([
    {
      id: 1,
      school: "Brenau University",
      program: "MS in Information Systems",
      field: "Computer & Information Systems",
      location: "Georgia",
      level: "master",
      tuitionUSD: 28510,
      link: "https://example.com/brenau",
      type: "Private not-for-profit",
      ratio: "11:1",
    },
    {
      id: 2,
      school: "CUNY - Borough of Manhattan Community College",
      program: "A.S. in Computer Science",
      field: "Computer & Information Systems",
      location: "New York",
      level: "associate",
      tuitionUSD: 7200,
      link: "https://example.com/bmcc",
      type: "Public",
      ratio: "18:1",
    },
    {
      id: 3,
      school: "Johns Hopkins Whiting School of Engineering",
      program: "MSE in Data Science",
      field: "Engineering",
      location: "Maryland",
      level: "master",
      tuitionUSD: 56313,
      link: "https://example.com/jhu",
      type: "Private not-for-profit",
      ratio: "35:1",
    },
    {
      id: 4,
      school: "South Dakota School of Mines and Technology",
      program: "B.S. in Computer Engineering",
      field: "Engineering",
      location: "South Dakota",
      level: "bachelor",
      tuitionUSD: 17400,
      link: "https://example.com/sdsmt",
      type: "Public",
      ratio: "15:1",
    },
    {
      id: 5,
      school: "George Mason University",
      program: "B.S. in Information Technology",
      field: "Computer & Information Systems",
      location: "Virginia",
      level: "bachelor",
      tuitionUSD: 36024,
      link: "https://example.com/gmu",
      type: "Public",
      ratio: "16:1",
    },
    {
      id: 6,
      school: "Full Sail University",
      program: "M.S. in Game Design",
      field: "Computer & Information Systems",
      location: "Florida",
      level: "master",
      tuitionUSD: 88000,
      link: "https://example.com/full-sail",
      type: "Private for-profit",
      ratio: "8:1",
    },
  ]), []);

  return (
    <div id="pane-gpt" className="ai-wrap" style={{ minHeight: "100dvh" }}>
      {/* Everything except modal gets wrapped for inert toggling */}
      <div id="app-shell">
        {/* ===== Ribbon ===== */}
        <div className="ai-container">
          <div className="ai-ribbon ai-header">
            <div className="ai-ribbon-left ai-flex-row ai-gap-8 ai-align-center ai-minw-0">
              <img src={logo} alt="ISP GPT" width={36} height={36} />
              <div>
                <div className="ai-h2">ISP GPT for Advisory</div>
                <div className="ai-sub">Modern AI engines for student guidance</div>
              </div>
              <span className="ai-dot" style={{ background: statusColor }} />
              <span className="ai-online" style={{ color: statusColor }}>{connectedText}</span>
            </div>

            <div className="ai-ribbon-right ai-gap-8">
              {/* THEME TOGGLE BUTTON */}
              <button
                className="btn btn-light"
                onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                aria-pressed={theme === "dark"}
                title={theme === "light" ? "Switch to Dark theme" : "Switch to Light theme"}
              >
                <span className="only-light">🌙 Dark mode</span>
                <span className="only-dark">☀️ Light mode</span>
              </button>

              <div className="ai-input-stack">
                <label className="sr-only" htmlFor="top-email">Student email</label>
                <input
                  id="top-email"
                  className="ai-email-top form-control"
                  placeholder="student@email.com"
                  value={studentEmail}
                  onChange={(e) => setStudentEmail(e.target.value)}
                  aria-label="Student email"
                  type="email"
                  inputMode="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                />
                <div className="ai-help" aria-live="polite">
                  {!studentEmail ? "Enter an email to enable predictive & targeted analyses."
                    : /\S+@\S+\.\S+/.test(studentEmail) ? "" : "That email looks malformed."}
                </div>
              </div>

              <button
                className="btn btn-light"
                onClick={() => setProfileVisible((v) => !v)}
                aria-pressed={profileVisible}
                title={profileVisible ? "Hide profile" : "Show profile"}
              >
                {profileVisible ? "Profile ON" : "Profile OFF"}
              </button>

              <div className="ai-seg" role="tablist" aria-label="Module switch">
                <button
                  id="seg-engine"
                  className={`ai-seg-btn ${tab === "engine" ? "active" : ""}`}
                  onClick={() => { setTab("engine"); /* don't force chooser; default shows General */ }}
                  role="tab"
                  aria-selected={tab === "engine"}
                  ref={openEngineBtnRef}
                >
                  ⚙️ AI Engines
                </button>
                <button
                  id="seg-knowledge"
                  className={`ai-seg-btn ${tab === "knowledge" ? "active" : ""}`}
                  onClick={() => setTab("knowledge")}
                  role="tab"
                  aria-selected={tab === "knowledge"}
                >
                  💬 Chat
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ===== Engine (dynamic) ===== */}
        {tab === "engine" && (
          <div className="ai-container">
            <header className="ai-card ai-card__head">
              <div>
                <div className="ai-h2">AI Engines</div>
                <div className="ai-sub">Choose a mode to begin</div>
              </div>
              <div className="ai-actions">
                {mode && (
                  <span className="ai-winner">
                    <span className="ai-winner__dot" /> Mode: {mode[0].toUpperCase() + mode.slice(1)}
                  </span>
                )}
                <button className="btn btn-light ai-card__browse" onClick={() => setShowEngineChooser(true)} title="Change Engine">
                  Change Engine
                </button>
              </div>
            </header>

            <div className={`ai-grid ${showProfile ? "with-profile" : ""}`}>
              {/* LEFT: module area */}
              <div className="main-col">
                <div className="ai-card" role="region" aria-label="Engine">
                  {/* General */}
                  {mode === "general" && (
                    <>
                      <div className="ai-top5-head">
                        <div>📚 General Model <span className="ai-top5-meta">— browse & filter programs</span></div>
                      </div>
                      <div className="ai-pad">
                        <Generalmodel data={generalData} options={generalOptions} minimal />
                      </div>
                    </>
                  )}

                  {/* Predictive */}
                  {mode === "predictive" && (
                    <>
                      <div className="ai-top5-head">
                        <div>
                          ⭐ Recommended Programs <span className="ai-top5-meta">— ordered by AI likelihood</span>
                        </div>
                        <div className="ai-actions">
                          <button className="btn btn-light" onClick={clearTop5Results} disabled={analyzing || top5.length === 0} title="Clear Top-5">🧹 Clear</button>
                        </div>
                      </div>

                      <Top5Mini items={top5} loading={analyzing} onGenerate={runPredictive} onClear={clearTop5Results} email={studentEmail} showHeader />
                    </>
                  )}

                  {/* Targeted */}
                  {mode === "targeted" && (
                    <>
                      <div className="ai-card__head">
                        <div className="ai-card__label">🎯 Targeted Check</div>
                        <div className="ai-actions"><span className="ai-chip">Analyze a specific program</span></div>
                      </div>

                      <div className="ai-pad ai-border-bottom">
                        <TargetedControls
                          schools={schools as any}
                          schoolsLoading={schoolsLoading}
                          schoolsErr={schoolsErr}
                          analyzing={analyzing}
                          selectedSchoolId={selSchoolId}
                          onSelectSchoolId={setSelSchoolId}
                          selectedProgramIdx={selProgramIdx}
                          onSelectProgramIdx={setSelProgramIdx}
                          url={singleQuery}
                          onUrlChange={setSingleQuery}
                          onRun={runTargeted}
                          onClear={() => { setSelSchoolId(""); setSelProgramIdx(""); setSingleQuery(""); setSingleResult(null); }}
                          activeProgramUrl={
                            (typeof selProgramIdx === "number" && schools.find((s) => s.id === selSchoolId)?.programs?.[selProgramIdx]?.url) ||
                            (isHttpUrl(singleQuery) ? singleQuery.trim() : null)
                          }
                        />
                        {schoolsErr ? <div role="alert" className="ai-banner ai-banner--error" style={{ marginTop: 8 }}>Failed to load schools: {String(schoolsErr)}</div> : null}
                      </div>

                      {singleResult && (
                        <ol className="ai-top5-list ai-result" aria-live="polite">
                          <li className="ai-top5-item ai-killer">
                            <TargetedCheck item={singleResult} email={studentEmail} onClear={() => setSingleResult(null)} />
                          </li>
                        </ol>
                      )}
                    </>
                  )}

                  {/* Comparative */}
                  {mode === "comparative" && (
                    <>
                      <div className="ai-top5-head">
                        <div>🧩 Comparative AI <span className="ai-top5-meta">— choose programs to compare</span></div>
                      </div>
                      <div className="ai-pad">
                        <ComparativeAI studentEmail={studentEmail} schools={schools} schoolsLoading={schoolsLoading} schoolsErr={schoolsErr} />
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* RIGHT: sticky profile */}
              {showProfile && (
                <aside className="profile-col" aria-label="Student profile">
                  <Suspense fallback={<div className="ai-card" role="status" aria-live="polite">Loading profile…</div>}>
                    <StudentProfileCard
                      {...({ email: studentEmail, intake, onEmailChange: setStudentEmail, onIntakeChange: setIntake, pdfEnabled, analyzing, onDownloadPdf: downloadPdf } as any)}
                    />
                  </Suspense>
                </aside>
              )}
            </div>
          </div>
        )}

        {/* ===== Knowledge Base (modern, neutral) ===== */}
        {tab === "knowledge" && (
          <div className="ai-container">
            <header className="ai-card ai-card__head">
              <div>
                <div className="ai-h2">Chat</div>
                <div className="ai-sub">Ask anything</div>
              </div>
              <div className="ai-actions">
                <button
                  className="btn btn-light ai-card__browse"
                  title="Clear conversation"
                  onClick={() => setChat([{ id: crypto.randomUUID(), role: "bot", html: sanitize(ensureRichFormatting("Hello! Ask me anything.")) }])}
                >
                  🧹 Clear
                </button>
                <button className="btn btn-primary ai-fixed-btn" onClick={handleRegenerate} title="Regenerate last response">
                  ↻ Regenerate
                </button>
              </div>
            </header>

            <div className="ai-grid single-col">
              <div className="main-col">
                <div className="ai-chat ai-card">
                  <div className="ai-chat-header">
                    <div className="ai-identity">
                      <div className="ai-logo">AI</div>
                      <div>
                        <div className="ai-title" style={{ fontWeight: 800 }}>Chat</div>
                        <div className="ai-subtitle" style={{ color: "var(--text-muted)" }}>General model</div>
                      </div>
                    </div>
                  </div>

                  <div className="ai-chat-body" ref={chatBodyRef}>
                    {chat.map((m) => (
                      <div key={m.id} className={`ai-msg ${m.role}`}>
                        {m.role !== "user" ? <div className="ai-avatar">🤖</div> : null}
                        <div className="ai-bubble" style={{ position: "relative" }}>
                          {/* Hover tools */}
                          <div
                            className="ai-actions"
                            style={{
                              position: "absolute",
                              right: 8,
                              top: 8,
                              gap: 6,
                              opacity: 0.0,
                              transition: "opacity .12s ease",
                            }}
                            onMouseEnter={(e) => ((e.currentTarget.style.opacity = "1"))}
                            onMouseLeave={(e) => ((e.currentTarget.style.opacity = "0"))}
                          >
                            <button
                              className="btn btn-light"
                              style={{ padding: "6px 8px", borderRadius: 10, fontSize: 12 }}
                              onClick={() => handleCopy(m.id, m.html)}
                              aria-label="Copy message"
                            >
                              {copiedMsgId === m.id ? "✓ Copied" : "Copy"}
                            </button>
                            {m.role !== "user" ? (
                              <button
                                className="btn btn-light"
                                style={{ padding: "6px 8px", borderRadius: 10, fontSize: 12 }}
                                onClick={handleRegenerate}
                                aria-label="Regenerate"
                              >
                                ↻
                              </button>
                            ) : null}
                          </div>

                          {/* Content */}
                          <div className="ai-text" dangerouslySetInnerHTML={{ __html: m.html }} />
                        </div>
                      </div>
                    ))}

                    {typing && (
                      <div className="ai-msg">
                        <div className="ai-avatar">🤖</div>
                        <div className="ai-bubble" aria-live="polite">
                          <span className="h-2 w-2 rounded-full" style={{ display: "inline-block" }}>•</span>
                          <span style={{ margin: "0 4px" }}>•</span>
                          <span>•</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="ai-chat-footer">
                    <form onSubmit={(e) => submitChat(e)} className="ai-composer" autoComplete="off">
                      <div className="ai-input-wrap">
                        <label className="sr-only" htmlFor="kb-input">Message</label>
                        <textarea
                          id="kb-input"
                          className="ai-input"
                          placeholder="Message the assistant…"
                          value={prompt}
                          onChange={(e) => setPrompt(e.target.value)}
                          onKeyDown={(e) => {
                            const el = e.currentTarget as HTMLTextAreaElement;
                            const lineHeight = 22, maxRows = 6;
                            el.style.height = "auto";
                            const rows = Math.min(maxRows, Math.floor(el.scrollHeight / lineHeight));
                            el.style.height = Math.max(46, rows * lineHeight) + "px";
                            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submitChat(); }
                          }}
                          aria-label="Message"
                        />
                        <button className="ai-icon-btn send btn-primary" type="submit" aria-label="Send" disabled={typing}>
                          📨 Send
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}
      </div>

      {/* ===== Engine Chooser Modal ===== */}
      {showEngineChooser && (
        <div className="engine-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="engine-chooser-title" aria-describedby="engine-chooser-desc">
          <div className="engine-modal-card">
            <div className="engine-modal-head">
              <div className="engine-modal-title" id="engine-chooser-title">Choose an AI Engine</div>
              <button className="engine-modal-close" aria-label="Close" onClick={() => setShowEngineChooser(false)} title="Close">✖</button>
            </div>
            <p className="engine-modal-subtitle" id="engine-chooser-desc">Pick one mode to continue. You can change it later.</p>

            <div className="engine-options">
              {/* NEW: General model option */}
              <button ref={firstBtnRef} className="engine-option" onClick={() => startEngine("general")}>
                <div className="engine-icon">📚</div>
                <div className="engine-name">General — Filter</div>
                <div className="engine-desc">Browse programs by field, location, and level.</div>
              </button>

              <button className="engine-option" onClick={() => startEngine("predictive")}>
                <div className="engine-icon">⚡</div>
                <div className="engine-name">Predictive — Top-5</div>
                <div className="engine-desc">AI ranks your best-fit programs instantly.</div>
              </button>

              <button className="engine-option" onClick={() => startEngine("comparative")}>
                <div className="engine-icon">🧩</div>
                <div className="engine-name">Comparative — Compare</div>
                <div className="engine-desc">Select programs and compare side-by-side.</div>
              </button>

              <button className="engine-option" onClick={() => startEngine("targeted")}>
                <div className="engine-icon">🎯</div>
                <div className="engine-name">Targeted — Specific Program</div>
                <div className="engine-desc">Paste a program link or pick from a school list.</div>
              </button>
            </div>

            <div className="engine-modal-footer">
              <button className="btn btn-light" onClick={() => setShowEngineChooser(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Portal */}
      <ToastHub items={toast.toasts} onClose={toast.remove} />
    </div>
  );
}
