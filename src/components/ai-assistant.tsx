import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Bot,
  ExternalLink,
  Loader2,
  Minimize2,
  Radar,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { askAiAssistant } from "@/lib/aegis-server";
import type { AiAssistantResponse } from "@/lib/aegis-assistant";
import type { TargetType } from "@/aegis/types";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  source?: "xai-grok" | "local-knowledge-engine";
  suggestedPrompts?: string[];
  relatedDocs?: Array<{ slug: string; title: string }>;
  suggestedTargets?: Array<{ type: TargetType; id: string; label: string }>;
}

const INITIAL_SUGGESTIONS = [
  "How does the GRIM test detect fraudulent means?",
  "Explain how citation cartels manipulate metrics",
  "How does AEGIS detect AI model contamination?",
  "What is the eight-agent investigation swarm?",
];

export function AiAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Hello! I am the **AEGIS AI Integrity Copilot**. Ask me about scientific fraud detection, statistical forensics (GRIM, p-curve), dataset contamination, or navigating the platform.",
      suggestedPrompts: INITIAL_SUGGESTIONS,
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      inputRef.current?.focus();
    }
  }, [open, messages.length]);

  async function handleSend(queryText?: string) {
    const q = (queryText ?? input).trim();
    if (!q || loading) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setLoading(true);

    try {
      const res: AiAssistantResponse = await askAiAssistant({
        data: { prompt: q },
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.answer,
          source: res.source,
          suggestedPrompts: res.suggestedPrompts,
          relatedDocs: res.relatedDocs,
          suggestedTargets: res.suggestedTargets,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "I encountered a temporary issue processing your request. Please try asking again or check the documentation chapters directly.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* Floating Trigger Button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-accent px-4 py-3 text-sm font-medium text-bg shadow-lg transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg"
          aria-label="Open AEGIS AI Assistant"
        >
          <Sparkles className="size-4" strokeWidth={2} />
          <span>AEGIS Copilot</span>
        </button>
      )}

      {/* Floating Assistant Modal / Drawer */}
      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="AEGIS AI Assistant"
          className="fixed bottom-5 right-5 z-50 flex h-[560px] w-[390px] max-w-[calc(100vw-24px)] flex-col rounded-xl border border-border bg-bg-elevated shadow-2xl"
        >
          {/* Header */}
          <header className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-md bg-accent/15 text-accent">
                <Bot className="size-4" strokeWidth={2} />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-fg">AEGIS Copilot</h3>
                <p className="text-[10px] text-fg-subtle">Scientific Integrity AI</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex size-8 items-center justify-center rounded-md text-fg-muted hover:bg-bg hover:text-fg"
                aria-label="Minimize"
              >
                <Minimize2 className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex size-8 items-center justify-center rounded-md text-fg-muted hover:bg-bg hover:text-fg"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
          </header>

          {/* Messages Area */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs leading-relaxed">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-lg p-3 ${
                    m.role === "user"
                      ? "bg-accent text-bg font-medium"
                      : "bg-bg border border-border text-fg-muted whitespace-pre-wrap"
                  }`}
                >
                  {m.content}
                </div>

                {/* Related links & suggestions on assistant messages */}
                {m.role === "assistant" && (
                  <div className="mt-2 w-full space-y-2">
                    {/* Suggested Targets */}
                    {m.suggestedTargets && m.suggestedTargets.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {m.suggestedTargets.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              void navigate({ to: "/cockpit" });
                            }}
                            className="inline-flex items-center gap-1 rounded bg-bg-subtle px-2 py-1 text-[11px] text-accent ring-1 ring-border hover:bg-bg"
                          >
                            <Radar className="size-3" />
                            <span>Scan {t.id}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Related Docs */}
                    {m.relatedDocs && m.relatedDocs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {m.relatedDocs.map((d) => (
                          <button
                            key={d.slug}
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              void navigate({
                                to: "/docs/$slug",
                                params: { slug: d.slug },
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded bg-bg-subtle px-2 py-1 text-[11px] text-fg hover:text-accent ring-1 ring-border"
                          >
                            <ExternalLink className="size-3" />
                            <span>{d.title}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Quick prompts */}
                    {m.suggestedPrompts && m.suggestedPrompts.length > 0 && idx === messages.length - 1 && (
                      <div className="space-y-1 pt-2">
                        <p className="text-[10px] font-medium uppercase tracking-wider text-fg-subtle">
                          Suggested questions
                        </p>
                        <div className="flex flex-col gap-1">
                          {m.suggestedPrompts.map((p, pIdx) => (
                            <button
                              key={pIdx}
                              type="button"
                              onClick={() => void handleSend(p)}
                              className="rounded border border-border bg-bg/50 px-2.5 py-1.5 text-left text-[11px] text-fg hover:border-accent hover:text-accent transition-colors"
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 rounded-lg border border-border bg-bg p-3 text-xs text-accent">
                <Loader2 className="size-3.5 animate-spin" />
                <span>Analyzing scientific integrity knowledge…</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Footer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="border-t border-border p-3"
          >
            <div className="flex items-center gap-2 rounded-md bg-bg px-3 py-1 ring-1 ring-border focus-within:ring-accent">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about GRIM, cartels, p-hacking…"
                className="h-9 w-full bg-transparent text-xs text-fg outline-none placeholder:text-fg-subtle"
                disabled={loading}
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="flex size-7 items-center justify-center rounded text-accent hover:bg-accent/10 disabled:opacity-40"
                aria-label="Send"
              >
                <Send className="size-3.5" />
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
