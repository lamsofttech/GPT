/* ========= Chat / Knowledge Base ========= */
export type ChatResponse = {
  fulfillmentText: string;
  source: "dialogflow" | "openai" | "none" | "mock-webhook" | "isp-rag";
  sessionId?: string;
  intent?: string | null;
  confidence?: number | null;
  fulfillmentMessages?: unknown[];
  parameters?: unknown;
  diagnosticInfo?: unknown;
  __raw?: unknown;
};

/* ===== Endpoints (proxy in dev, direct in prod) ===== */
/** Your PHP smart proxy (streams when ?stream=1). */
const SMART_ENDPOINT = import.meta.env.DEV
  ? "/smart" // dev proxy (vite)
  : "https://finsapdev.qhtestingserver.com/login/main/ken/student-management/school-application/backend/public/api/smart.php";

/** Recommender endpoints (unchanged) */
const RECO_EMAIL_URL = import.meta.env.DEV
  ? "/reco"
  : "https://finsapdev.qhtestingserver.com/login/main/ken/student-management/school-application/recommend_by_email.php";

const CHECK_SCHOOL_URL = import.meta.env.DEV
  ? "/check"
  : "https://finsapdev.qhtestingserver.com/login/main/ken/student-management/school-application/check_school.php";

/* ===== ISP RAG fallback endpoint (HF Space /ask) ===== */
const RAG_ENDPOINT =
  import.meta.env.VITE_RAG_ENDPOINT ||
  (import.meta as any).env?.REACT_APP_RAG_ENDPOINT ||
  "https://internationalscholarsprogram-local-rag-llama-clean.hf.space/ask";

const RAG_API_KEY =
  import.meta.env.VITE_RAG_API_KEY ||
  (import.meta as any).env?.REACT_APP_RAG_API_KEY ||
  ""; // optional x-api-key if you protected /ask

/* ===== Utils ===== */
function asArray<T = any>(val: unknown): T[] {
  return Array.isArray(val) ? (val as T[]) : [];
}

function normalizeFulfillment(raw: any): { text: string; source: ChatResponse["source"] } {
  if (!raw) return { text: "", source: "none" };
  const src: ChatResponse["source"] =
    raw?.source === "openai" || raw?.source === "dialogflow" || raw?.source === "mock-webhook" || raw?.source === "isp-rag"
      ? raw.source
      : "none";

  if (typeof raw === "string") return { text: raw, source: src };

  if (typeof raw.fulfillmentText === "string" && raw.fulfillmentText.trim()) {
    return { text: raw.fulfillmentText, source: src };
  }

  const msgs = asArray<any>(raw.fulfillmentMessages)
    .flatMap((m) => (Array.isArray(m?.text?.text) ? m.text.text : []))
    .filter((s) => typeof s === "string" && s.trim());
  if (msgs.length) return { text: msgs.join("\n"), source: src };

  const items = asArray<any>(raw.items);
  if (items.length) {
    const lines = items
      .map((it) => it?.html ?? it?.text ?? it?.description ?? it?.title ?? "")
      .filter((s) => typeof s === "string" && s.trim());
    if (lines.length) return { text: lines.join("\n"), source: src };
  }

  try {
    return { text: JSON.stringify(raw), source: src };
  } catch {
    return { text: "", source: src };
  }
}

/* ========= Non-streaming: Dialogflow primary → ISP RAG (/ask) fallback ========= */
export async function sendSmart(
  query: string,
  sessionId?: string,
  context?: Record<string, unknown>
): Promise<ChatResponse> {
  // 1) Primary: your PHP smart endpoint (which itself tries DF, then RAG JSON)
  let raw: any = null;
  try {
    const resp = await fetch(SMART_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, sessionId, context }),
    });

    if (resp.ok) {
      try {
        raw = await resp.json();
      } catch {
        try {
          raw = await resp.text();
        } catch {
          raw = null;
        }
      }
      const { text, source } = normalizeFulfillment(raw);
      if (text && text.trim()) {
        return {
          fulfillmentText: text,
          source: source || "dialogflow",
          sessionId: (raw as any)?.sessionId,
          intent: (raw as any)?.intent ?? null,
          confidence: typeof (raw as any)?.confidence === "number" ? (raw as any).confidence : null,
          fulfillmentMessages: asArray((raw as any)?.fulfillmentMessages),
          parameters: (raw as any)?.parameters,
          diagnosticInfo: (raw as any)?.diagnosticInfo,
          __raw: raw,
        };
      }
    }
    // non-200 or empty → fall through to RAG
  } catch {
    // network error → fall through
  }

  // 2) Fallback: direct RAG /ask
  try {
    const ragResp = await fetch(RAG_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(RAG_API_KEY ? { "x-api-key": RAG_API_KEY } : {}),
      },
      body: JSON.stringify({ question: query, ...(context || {}) }),
    });

    if (!ragResp.ok) {
      const msg = await ragResp.text().catch(() => "");
      return { fulfillmentText: `Error: RAG ${ragResp.status} ${msg}`.trim(), source: "none" };
    }

    const ragData = await ragResp.json().catch(() => ({}));
    const answer = typeof ragData === "string" ? ragData : ragData.answer ?? "";

    return {
      fulfillmentText: answer || "",
      source: "isp-rag",
      sessionId,
      intent: null,
      confidence: null,
      fulfillmentMessages: [{ text: { text: [answer] } }] as any,
      parameters: undefined,
      diagnosticInfo: undefined,
      __raw: ragData,
    };
  } catch (e: any) {
    return {
      fulfillmentText: `Error: ${e?.message || "RAG request failed"}`,
      source: "none",
    };
  }
}

/* ========= TRUE streaming (SSE): hit PHP smart.php?stream=1 ========= */
export type SmartContext = { email?: string; intake?: string } | undefined;

export async function sendSmartStream(
  prompt: string,
  sessionId: string,
  context: SmartContext,
  handlers: {
    onDelta: (chunk: string) => void;              // called for each token/chunk
    onDone?: (finalText?: string, meta?: any) => void; // called at 'done'
    onError?: (err: Error) => void;                // called on error
  },
  opts?: { signal?: AbortSignal }
) {
  const res = await fetch(`${SMART_ENDPOINT}?stream=1`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "text/event-stream",
    },
    body: JSON.stringify({ query: prompt, sessionId, context }),
    signal: opts?.signal
  });

  if (!res.ok || !res.body) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Stream HTTP ${res.status}: ${txt.slice(0, 200)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalAcc = "";
  let finalMeta: any = undefined;

  try {
    for (; ;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // Split SSE frames on blank line
      let sep: number;
      while ((sep = buffer.indexOf("\n\n")) >= 0) {
        const frame = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);

        if (!frame) continue;
        if (frame.startsWith(":")) continue; // keep-alive comments

        // Parse minimal SSE (event + data)
        const lines = frame.split("\n");
        let eventName: string | null = null;
        let dataPayload: string | null = null;

        for (const ln of lines) {
          if (ln.startsWith("event:")) eventName = ln.slice(6).trim();
          else if (ln.startsWith("data:")) {
            const piece = ln.slice(5).trim();
            dataPayload = dataPayload ? dataPayload + "\n" + piece : piece;
          }
        }

        if (eventName === "done") {
          // Some servers put meta in the 'done' payload.
          if (dataPayload) {
            try {
              const maybe = JSON.parse(dataPayload);
              if (maybe && typeof maybe === "object") finalMeta = { ...(finalMeta || {}), ...maybe };
            } catch { }
          }
          handlers.onDone?.(finalAcc, finalMeta);
          return;
        }

        if (dataPayload) {
          try {
            const obj = JSON.parse(dataPayload);
            // Proxied stream: { token: "..." } or { text: "..." }
            // Simulated stream: { text: "..." }
            // Optional meta: { meta: {...} }
            if (typeof obj.token === "string") {
              finalAcc += obj.token;
              handlers.onDelta(obj.token);
            } else if (typeof obj.text === "string") {
              finalAcc += obj.text;
              handlers.onDelta(obj.text);
            } else if (obj.meta) {
              finalMeta = { ...(finalMeta || {}), ...obj.meta };
            }
          } catch {
            // ignore malformed frame
          }
        }
      }
    }
    handlers.onDone?.(finalAcc, finalMeta);
  } catch (e: any) {
    if (e?.name === "AbortError") {
      // user pressed Stop—return what we accumulated
      handlers.onDone?.(finalAcc, finalMeta);
      return;
    }
    handlers.onError?.(e instanceof Error ? e : new Error(String(e)));
  } finally {
    try { reader.releaseLock(); } catch { }
  }
}

/* ========= Predictive Engine: Top-5 ========= */
export type Top5Item = {
  rank: number;
  school_name: string;
  program_name: string;
  program_id: string | null;
  score: number; // 0..100 from backend
  why?: string[];
  components?: Record<string, number>;
  explain?: unknown;
  links?: { program?: string };
};

export async function fetchTop5ByEmail(email: string, topK = 5): Promise<Top5Item[]> {
  if (!email) throw new Error("Missing email");

  const resp = await fetch(RECO_EMAIL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, top_k: topK }),
  });

  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

  const data = await resp.json();
  if (!data.ok || !Array.isArray(data.data)) {
    throw new Error(data.error || "Bad response");
  }
  return data.data;
}

/* ========= Targeted School Check (STRICT) ========= */
export type SingleCheckUI = {
  rank: number;
  school: string;
  program: string;
  program_id: string | null;
  score: number; // normalized 0..1 for UI bars
  reasons: string[];
  components?: Record<string, number>;
  explain?: unknown;
  link?: string | null;
};

function mapRow(row: any): SingleCheckUI {
  return {
    rank: row?.rank ?? 1,
    school: row?.school_name ?? row?.school ?? "Unknown School",
    program: row?.program_name ?? row?.program ?? "Program",
    program_id: row?.program_id ?? null,
    score: typeof row?.score === "number" ? row.score / 100 : 0,
    reasons: Array.isArray(row?.why) ? row.why : [],
    components: row?.components ?? undefined,
    explain: row?.explain ?? undefined,
    link: row?.links?.program ?? row?.program_url ?? null,
  };
}

export async function checkSchoolProgram(
  email: string,
  school: string,
  program: string,
  options?: {
    preferred_intake?: string;
    budget_usd?: number;
    ug_discipline_id?: number;
    min_acceptance_pct?: number;
    min_score_cutoff?: number;
    weights?: Record<string, number>;
    diversity?: { mmr_lambda?: number; max_per_school?: number };
    must_have_tags?: string[];
    must_not_tags?: string[];
    prefer_tags?: string[];
    avoid_tags?: string[];
    prefer_universities?: string[];
    avoid_universities?: string[];
  }
): Promise<SingleCheckUI | null> {
  if (!email) throw new Error("Missing email");
  if (!school) throw new Error("Missing school");
  if (!program) throw new Error("Missing program");

  const body = { email, school, program, ...(options || {}) };

  const r = await fetch(CHECK_SCHOOL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!r.ok) throw new Error(`HTTP ${r.status}`);

  const data = await r.json();
  if (data?.ok && Array.isArray(data.data) && data.data[0]) return mapRow(data.data[0]);
  if (data?.ok && Array.isArray(data.data) && data.data.length === 0) return null;

  // Fallback (top_k:1)
  const rf = await fetch(RECO_EMAIL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, top_k: 1, q: `${school} ${program}`, preferred_intake: options?.preferred_intake }),
  });
  if (!rf.ok) throw new Error(`HTTP ${rf.status}`);
  const j = await rf.json();
  if (!j?.ok || !Array.isArray(j.data) || j.data.length === 0) return null;
  return mapRow(j.data[0]);
}

export async function checkSchoolByUrl(
  email: string,
  program_url: string,
  options?: {
    preferred_intake?: string;
    budget_usd?: number;
    ug_discipline_id?: number;
    min_acceptance_pct?: number;
    min_score_cutoff?: number;
    weights?: Record<string, number>;
    diversity?: { mmr_lambda?: number; max_per_school?: number };
    must_have_tags?: string[];
    must_not_tags?: string[];
    prefer_tags?: string[];
    avoid_tags?: string[];
    prefer_universities?: string[];
    avoid_universities?: string[];
  }
): Promise<SingleCheckUI | null> {
  if (!email) throw new Error("Missing email");
  if (!program_url) throw new Error("Missing program_url");

  const body = { email, program_url, ...(options || {}) };

  const r = await fetch(CHECK_SCHOOL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!r.ok) throw new Error(`HTTP ${r.status}`);

  const data = await r.json();
  if (data?.ok && Array.isArray(data.data) && data.data[0]) return mapRow(data.data[0]);
  if (data?.ok && Array.isArray(data.data) && data.data.length === 0) return null;

  // Fallback (top_k:1)
  const rf = await fetch(RECO_EMAIL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, top_k: 1, program_url, preferred_intake: options?.preferred_intake }),
  });
  if (!rf.ok) throw new Error(`HTTP ${rf.status}`);
  const j = await rf.json();
  if (!j?.ok || !Array.isArray(j.data) || j.data.length === 0) return null;
  return mapRow(j.data[0]);
}

/* Optional: keep the old name as a thin wrapper for backwards-compat */
export async function checkSchoolForStudent(
  email: string,
  queryOrUrl: string,
  options?: Parameters<typeof checkSchoolProgram>[3]
): Promise<SingleCheckUI | null> {
  if (!email) throw new Error("Missing email");
  if (!queryOrUrl) throw new Error("Missing school/program query");
  const isUrl = /^https?:\/\//i.test(queryOrUrl);
  if (isUrl) return checkSchoolByUrl(email, queryOrUrl, options);

  const parts = queryOrUrl
    .split(/\s{2,}|\t|—|–|-/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    const school = parts[0];
    const program = parts.slice(1).join(" ");
    return checkSchoolProgram(email, school, program, options);
  }

  const rf = await fetch(RECO_EMAIL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, top_k: 1, q: queryOrUrl, preferred_intake: options?.preferred_intake }),
  });
  if (!rf.ok) throw new Error(`HTTP ${rf.status}`);
  const j = await rf.json();
  if (!j?.ok || !Array.isArray(j.data) || j.data.length === 0) return null;
  return mapRow(j.data[0]);
}
