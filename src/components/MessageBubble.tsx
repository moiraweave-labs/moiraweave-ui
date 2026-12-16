import { Activity, Archive, Bot, CircleStop, User, RefreshCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type AgentMessage } from "../api";
import { isActiveRunStatus } from "../utils";
import { StateBadge } from "./common";

export function MessageBubble({
  message,
  hasReply,
  selected,
  onCancel,
  onInspect,
  onRetry
}: {
  message: AgentMessage;
  hasReply: boolean;
  selected?: boolean;
  onCancel?: (runId: string) => void;
  onInspect?: (message: AgentMessage) => void;
  onRetry?: (text: string) => void;
}) {
  const isUser = message.role === "user";
  const source = message.context?.document_source as { name?: unknown; sections?: unknown } | undefined;
  const canCancel = Boolean(message.run_id) && isActiveRunStatus(message.run_status);
  const selectedClass = selected
    ? isUser
      ? "ring-2 ring-white/30"
      : "ring-1 ring-emerald-500/30"
    : "";
  return (
    <div className={`flex gap-3.5 ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-panel text-emerald-400">
          <Bot className="h-4 w-4" />
        </div>
      )}
      <div
        className={`min-w-0 max-w-[85%] rounded-xl px-4 py-3 text-sm ${
          isUser
            ? "bg-[#25423e] text-slate-100"
            : "border border-slate-800/80 bg-panel/80 text-slate-300"
        } ${selectedClass}`}
      >
        <div className="mb-1 text-xs font-medium text-slate-400">
          {isUser ? "You" : message.role === "assistant" ? "Agent" : message.role}
        </div>
        <div className="whitespace-pre-wrap leading-relaxed">{message.message}</div>
        {isUser && typeof source?.name === "string" && Array.isArray(source.sections) && (
          <DocumentSource name={source.name} sections={source.sections.filter(Number.isInteger)} runId={message.run_id} />
        )}
        {hasReply && onRetry && (
          <button className="mt-2 flex items-center gap-1 text-xs text-emerald-200 hover:underline" onClick={() => onRetry(message.message)}>
            <RefreshCcw size={12}/>Retry
          </button>
        )}
        {message.run_id && !hasReply && (
          <div className={`mt-3 border-t pt-2 ${isUser ? "border-white/20" : "border-slate-800"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                className={`font-mono text-xs font-semibold underline-offset-2 hover:underline ${isUser ? "text-white" : "text-sky-300"}`}
                to={`/runs/${message.run_id}`}
              >
                {message.run_id.slice(0, 8)}
              </Link>
              {message.run_status && <StateBadge state={message.run_status} />}
              {message.artifact_count ? (
                <span className="text-xs font-semibold text-slate-300">
                  {message.artifact_count} artifact{message.artifact_count === 1 ? "" : "s"}
                </span>
              ) : null}
            </div>
            {message.latest_event && (
              <div className={`mt-1 text-xs ${isUser ? "text-white/75" : "text-slate-500"}`}>
                {message.latest_event.type}: {message.latest_event.message}
              </div>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {onInspect && (
                <button
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold ${
                    isUser
                      ? "border-white/20 bg-white/10 text-white hover:bg-white/15"
                      : "border-slate-800 bg-slate-900/40 text-slate-300 hover:bg-slate-800/60"
                  }`}
                  onClick={() => onInspect(message)}
                  type="button"
                >
                  <Activity className="h-3 w-3" />
                  Inspect
                </button>
              )}
              <Link
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold ${
                  isUser
                    ? "border-white/20 bg-white/10 text-white hover:bg-white/15"
                    : "border-slate-800 bg-slate-900/40 text-slate-300 hover:bg-slate-800/60"
                }`}
                to={`/artifacts?run_id=${encodeURIComponent(message.run_id)}`}
              >
                <Archive className="h-3 w-3" />
                Artifacts
              </Link>
              {canCancel && onCancel && (
                <button
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold ${
                    isUser
                      ? "border-white/20 bg-white/10 text-white hover:bg-white/15"
                      : "border-red-500/20 bg-red-500/10 text-red-300 hover:bg-red-500/15"
                  }`}
                  onClick={() => onCancel(message.run_id!)}
                  type="button"
                >
                  <CircleStop className="h-3 w-3" />
                  Cancel
                </button>
              )}
              {isUser && onRetry && (
                <button
                  className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-white/10 px-2 py-1 text-xs font-semibold text-white hover:bg-white/15"
                  onClick={() => onRetry(message.message)}
                  type="button"
                >
                  <RefreshCcw className="h-3 w-3" />
                  Retry
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      {isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
          <User className="h-4 w-4" />
        </div>
      )}
    </div>
  );
}

function DocumentSource({ name, sections, runId }: { name: string; sections: number[]; runId?: string | null }) {
  const [open, setOpen] = useState(false);
  const run = useQuery({
    queryKey: ["run", runId],
    queryFn: () => api.run(runId!),
    enabled: open && Boolean(runId),
    retry: false
  });
  const excerpts = run.data?.payload?.reference_sections;
  if (!sections.length) return <p className="mt-2 text-xs text-slate-300">{name} · No matching sections</p>;
  return <details className="mt-2 max-h-52 overflow-auto text-xs" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer break-words text-emerald-200">
      {name} · {sections.map(n => `[${n}]`).join(" ")}
    </summary>
    {open && (run.isLoading ? <p>Loading excerpts…</p> : Array.isArray(excerpts) ?
      excerpts.map(item => item && Number.isInteger(item.section) && typeof item.text === "string" &&
        <blockquote key={item.section} className="mt-2 whitespace-pre-wrap break-words border-l border-emerald-300/50 pl-3 leading-relaxed">
          [{item.section}] {typeof item.file === "string" && <strong>{item.file} · </strong>}{item.text}
        </blockquote>) : <p>Excerpts unavailable.</p>)}
  </details>;
}
