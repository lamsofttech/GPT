import React, { useEffect, useMemo, useRef, useState } from "react";
import { sendSmartStream } from "../lib/api";

// shadcn/ui
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";

// extras
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { motion, useReducedMotion } from "framer-motion";
import { Bot, Send, Copy, Check, StopCircle, Plus, User, ChevronDown, ChevronLast, Settings } from "lucide-react";

/**
 * Ultra-minimal Chat UI with streaming + auto-formatting of assistant text.
 */

type Role = "user" | "assistant" | "system";
type ChatMsg = { id: string; role: Role; content: string; streaming?: boolean };
type Thread = { id: string; title: string; createdAt: number; messages: ChatMsg[] };

const KEY = "general_threads_v1";
const SESSION_KEY = "gen_session";

function loadThreads(): Thread[] { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } }
function saveThreads(threads: Thread[]) { localStorage.setItem(KEY, JSON.stringify(threads)); }
function titleFromPrompt(s: string) { const t = (s || "").replace(/\s+/g, " ").trim(); return t ? (t.length > 40 ? t.slice(0, 40) + "…" : t) : "New chat"; }

/* =========================================================
   🔹 Plain-text → Markdown (Title + Bullets) formatter
   ========================================================= */
function hasMdHeading(s: string) {
  return /^\s{0,3}#{1,6}\s.+/m.test(s);
}
function hasMdList(s: string) {
  return /^\s*([-*+]\s+|\d+\.\s+)/m.test(s);
}
function hasCodeFence(s: string) {
  return /```/.test(s);
}
function looksAlreadyStructured(s: string) {
  return hasMdHeading(s) || hasMdList(s) || hasCodeFence(s);
}
function normalize(s: string) {
  return s.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
}
function extractTitle(s: string) {
  const text = s.replace(/\s+/g, " ").trim();
  if (!text) return "Response";
  const firstPara = text.split(/\n{2,}/)[0];
  const firstSentence = firstPara.split(/(?<=[.!?])\s+/)[0];
  const raw = firstSentence.length <= 90 ? firstSentence : firstPara.slice(0, 88) + "…";
  // Light title case without shouting existing ALLCAPS tokens
  try {
    return raw
      .replace(/\b(\w)(\w*)/g, (m, a, b) => (m.toUpperCase() === m ? m : a.toUpperCase() + b.toLowerCase()))
      .replace(/\b(Of|And|Or|For|To|In|On|At|A|An|The)\b/g, (x) => x.toLowerCase());
  } catch { return raw; }
}
function toBulletsFromText(s: string) {
  const noTags = s.replace(/<[^>]+>/g, "").trim();
  const [firstBlock, ...rest] = noTags.split(/\n{2,}/).map(x => x.trim()).filter(Boolean);
  const bulletSource = rest.length ? rest.join("\n\n") : noTags.replace(firstBlock || "", "").trim();

  const lines = bulletSource
    ? bulletSource
      .split(/\n+/)
      .flatMap(ln => ln.split(/(?<=[.!?])\s+(?=[A-Z0-9\-•])/))
      .map(x => x.replace(/^[-–—•\s]+/, "").trim())
      .filter(x => x.length > 0)
    : [];

  return { firstBlock: firstBlock || noTags, bullets: lines };
}

/** Convert raw assistant text to pretty Markdown with a title + bullet list,
 * unless it already looks like structured Markdown. */
function makePrettyMarkdown(raw: string): string {
  const input = normalize(raw);
  if (!input) return "";

  if (looksAlreadyStructured(input)) {
    // Keep authoring intent; just normalize spacing.
    return normalize(input);
  }

  const { firstBlock, bullets } = toBulletsFromText(input);
  const title = extractTitle(firstBlock);

  if (bullets.length < 2) {
    // Not enough bullet candidates – show a short titled paragraph
    return `### ${title}\n\n${input}`;
  }

  const mdList = bullets.map(b => `- ${b}`).join("\n");
  return `### ${title}\n\n${mdList}`;
}

export default function GeneralChat() {
  const prefersReducedMotion = useReducedMotion();

  const [threads, setThreads] = useState<Thread[]>(() => {
    const ex = loadThreads();
    if (ex.length) return ex;
    const first: Thread = { id: crypto.randomUUID(), title: "New chat", createdAt: Date.now(), messages: [] };
    saveThreads([first]);
    return [first];
  });
  const [activeId, setActiveId] = useState<string>(() => threads[0]?.id);
  const active = threads.find(t => t.id === activeId)!;

  const [prompt, setPrompt] = useState("");
  const [typing, setTyping] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingAbort, setPendingAbort] = useState<AbortController | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [lastUser, setLastUser] = useState<string>("");

  const [sessionId] = useState<string>(() => {
    const ex = localStorage.getItem(SESSION_KEY);
    if (ex) return ex;
    const fresh = crypto.randomUUID();
    localStorage.setItem(SESSION_KEY, fresh);
    return fresh;
  });

  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (bodyRef.current && atBottom) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [active?.messages?.length, typing]);

  function mutActive(mut: (t: Thread) => Thread) {
    setThreads(prev => { const next = prev.map(t => t.id === active.id ? mut(t) : t); saveThreads(next); return next; });
  }

  const quickPrompts = useMemo(() => [
    "Summarize today’s top 3 tech stories.",
    "Explain quantum computing like I’m 12.",
    "Draft a concise email asking for a meeting.",
    "What’s the difference between TCP and UDP?",
  ], []);

  async function sendMessage(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const q = prompt.trim();
    if (!q) return;

    const userId = crypto.randomUUID();
    const botId = crypto.randomUUID();
    setTyping(true);
    setLastUser(q);

    mutActive(t => ({
      ...t,
      title: t.title === "New chat" ? titleFromPrompt(q) : t.title,
      messages: [
        ...t.messages,
        { id: userId, role: "user", content: q },
        { id: botId, role: "assistant", content: "", streaming: true }
      ],
    }));

    const aborter = new AbortController();
    setPendingAbort(aborter);

    const onDelta = (d: string) => {
      setThreads(prev => {
        const next = prev.map(t => t.id === active.id ? {
          ...t,
          messages: t.messages.map(m => m.id === botId ? { ...m, content: (m.content || "") + d } : m),
        } : t);
        saveThreads(next);
        return next;
      });
    };

    const onDone = (final?: string) => {
      setTyping(false); setPendingAbort(null);
      setThreads(prev => {
        const next = prev.map(t => t.id === active.id ? {
          ...t,
          messages: t.messages.map(m => {
            if (m.id !== botId) return m;
            const raw = final ?? m.content;
            // 🔸 Apply pretty formatting here (post-stream)
            const pretty = makePrettyMarkdown(raw);
            return { ...m, content: pretty, streaming: false };
          }),
        } : t);
        saveThreads(next);
        return next;
      });
    };

    const onError = (_err: Error) => {
      setTyping(false); setPendingAbort(null);
      setThreads(prev => {
        const next = prev.map(t => t.id === active.id ? {
          ...t,
          messages: t.messages.map(m => m.id === botId ? { ...m, content: "Hmm… couldn’t complete that. Try rephrasing.", streaming: false } : m),
        } : t);
        saveThreads(next);
        return next;
      });
    };

    try {
      await sendSmartStream(q, sessionId, {}, { onDelta, onDone, onError }, { signal: aborter.signal });
    } catch (err: any) {
      if (err?.name !== "AbortError") onError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setPrompt("");
      inputRef.current?.focus();
    }
  }

  function newChat() {
    const t: Thread = { id: crypto.randomUUID(), title: "New chat", createdAt: Date.now(), messages: [] };
    const next = [t, ...threads]; setThreads(next); setActiveId(t.id); saveThreads(next);
  }

  function onScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget; const near = el.scrollHeight - el.scrollTop - el.clientHeight < 32; setAtBottom(near);
  }

  const canStop = Boolean(pendingAbort);

  return (
    <div className="grid h-screen grid-cols-1 lg:grid-cols-[260px_1fr] gap-3 p-3">
      {/* Sidebar */}
      <aside className="hidden lg:flex flex-col rounded-2xl border bg-white/70 backdrop-blur supports-[backdrop-filter]:bg-white/60 border-slate-200 shadow-sm">
        <div className="p-3 flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-800">Chats</div>
          <Button variant="outline" size="icon" className="h-8 w-8 rounded-lg" onClick={newChat}><Plus className="h-4 w-4" /></Button>
        </div>
        <Separator />
        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {threads.map(t => (
              <button
                key={t.id}
                onClick={() => setActiveId(t.id)}
                className={[
                  "w-full text-left px-3 py-2 rounded-xl text-sm",
                  t.id === activeId ? "bg-slate-100 ring-1 ring-slate-200" : "hover:bg-slate-50"
                ].join(" ")}
              >
                {t.title}
              </button>
            ))}
          </div>
        </ScrollArea>
        <Separator />
        <div className="p-3 flex items-center justify-between text-xs text-slate-500">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="rounded-xl">GPT-5 Thinking <ChevronDown className="ml-1 h-4 w-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem>GPT-5 Thinking</DropdownMenuItem>
              <DropdownMenuItem>Fast</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="ghost" size="icon" className="h-7 w-7"><Settings className="h-4 w-4" /></Button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex flex-col rounded-2xl border bg-white/70 backdrop-blur supports-[backdrop-filter]:bg-white/60 border-slate-200 shadow-sm overflow-hidden">
        {/* Chat area */}
        <div ref={bodyRef} onScroll={onScroll} className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl w-full p-4 space-y-4">
            {/* Quick prompts */}
            {active.messages.length === 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {quickPrompts.map(qp => (
                  <Button key={qp} variant="secondary" size="sm" className="rounded-full" onClick={() => setPrompt(qp)}>{qp}</Button>
                ))}
              </div>
            )}

            {(active?.messages || []).map(m => (
              <motion.div
                key={m.id}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
              >
                <div className="flex items-start gap-3">
                  <div className={[
                    "flex h-8 w-8 items-center justify-center rounded-md ring-1",
                    m.role === "user" ? "bg-sky-50 ring-sky-100 text-sky-600" : "bg-slate-100 ring-slate-200"
                  ].join(" ")}>
                    {m.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4 text-slate-700" />}
                  </div>
                  <div className={[
                    "relative w-full rounded-2xl px-3 py-2 text-sm shadow-sm ring-1",
                    m.role === "user" ? "bg-sky-50 ring-sky-100 text-slate-900" : "bg-white ring-slate-200 text-slate-900"
                  ].join(" ")}>
                    <div className="prose prose-sm max-w-none prose-p:my-2 prose-ul:my-2 prose-li:my-0.5 prose-code:px-1 prose-code:rounded prose-code:bg-slate-100/80 prose-code:text-slate-800">
                      {/* While streaming, show raw; onDone we replace content with pretty Markdown */}
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {m.content || (m.streaming ? "" : "")}
                      </ReactMarkdown>
                      {m.streaming && (<span className="inline-block h-4 w-2 align-baseline bg-slate-300 animate-pulse ml-0.5" />)}
                    </div>
                    {/* Copy on hover */}
                    {!m.streaming && m.role !== "system" && (
                      <div className="absolute -bottom-3 right-2 opacity-0 hover:opacity-100 transition">
                        <Button
                          variant="secondary"
                          size="xs"
                          className="h-6 rounded-full px-2 text-[11px]"
                          onClick={async () => {
                            await navigator.clipboard.writeText(m.content);
                            setCopiedId(m.id);
                            setTimeout(() => setCopiedId(id => id === m.id ? null : id), 1200);
                          }}
                        >
                          {copiedId === m.id ? <Check className="h-3.5 w-3.5 mr-1" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                          {copiedId === m.id ? "Copied" : "Copy"}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}

            {/* jump-to-bottom */}
            {!atBottom && (
              <div className="sticky bottom-4 flex justify-center">
                <Button
                  size="sm"
                  className="rounded-full shadow"
                  onClick={() => {
                    if (!bodyRef.current) return;
                    bodyRef.current.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
                  }}
                >
                  Jump to latest <ChevronLast className="ml-1 h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Composer */}
        <div className="sticky bottom-0 border-t border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto max-w-3xl p-3">
            <form onSubmit={sendMessage} className="flex items-end gap-2">
              <div className="flex-1">
                <Textarea
                  ref={inputRef}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Message the assistant…"
                  rows={1}
                  className="min-h-[46px] max-h-[220px] resize-none rounded-2xl border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-200"
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); sendMessage(); }
                    if (e.key === "ArrowUp" && !prompt) { e.preventDefault(); setPrompt(lastUser); }
                    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
                  }}
                />
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <div>Enter to send · Shift+Enter for newline · ↑ to edit last</div>
                  {canStop ? (
                    <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-[12px]" onClick={() => pendingAbort?.abort()}>
                      <StopCircle className="h-3.5 w-3.5 mr-1" /> Stop generating
                    </Button>
                  ) : null}
                </div>
              </div>
              <Button type="submit" disabled={typing} className="rounded-xl"><Send className="mr-1 h-4 w-4" /> Send</Button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
