import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient
} from "@tanstack/react-query";
import {
  Activity,
  Archive,
  Bot,
  CircleStop,
  ShieldCheck,
  MessageSquare,
  Play,
  Plus,
  RefreshCcw,
  Send
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, streamRunEvents } from "../api";
import type {
  AgentMessage,
  AgentSession,
  AgentSessionHealth,
  RunEvent
} from "../api";
import { useAuthProfile } from "../auth";
import {
  AgentTurnDetails,
  type AgentTurnStreamStatus
} from "../components/AgentTurnDetails";
import {
  ChannelPills,
  ErrorMessage,
  Panel,
  PermissionNotice,
  StateBadge
} from "../components/common";
import { DocumentDialog } from "../components/DocumentDialog";
import { ScheduleDialog } from "../components/ScheduleDialog";
import { NewModelAgent } from "../components/NewModelAgent";
import { MessageBubble } from "../components/MessageBubble";
import {
  agentChannels,
  isDemoAgent,
  agentRuntimeSummary,
  formatDate,
  isActiveRunStatus,
  isAttentionRunStatus
} from "../utils";

type HistoryFilter = "all" | "active" | "attention" | "artifacts";

export function AgentConsole() {
  const { canOperate, canAdmin, profile } = useAuthProfile();
  const workloads = useQuery({ queryKey: ["workloads"], queryFn: api.workloads });
  const agents = useMemo(
    () => (workloads.data || []).filter((item) => item.type === "agent-service"),
    [workloads.data]
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedAgent = searchParams.get("agent") || "";
  const requestedSessionId = searchParams.get("session_id") || "";
  const [agent, setAgent] = useState(() => requestedAgent);
  const [selected, setSelected] = useState<AgentSession | null>(null);
  const [message, setMessage] = useState("");
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [streamedEvents, setStreamedEvents] = useState<Record<string, RunEvent>>({});
  const [streamStatuses, setStreamStatuses] = useState<
    Record<string, AgentTurnStreamStatus>
  >({});
  const queryClient = useQueryClient();
  const selectedAgent = useMemo(
    () => agents.find((item) => item.name === agent),
    [agent, agents]
  );
  const model = (selectedAgent?.manifest?.spec as {
    agent?: { adapter?: string; runtimeRequirements?: { mcp?: { enabled?: boolean } } }
  } | undefined)?.agent;
  const requestedAgentKnown = Boolean(
    requestedAgent && agents.some((item) => item.name === requestedAgent)
  );
  const channels = useMemo(
    () => agentChannels(selectedAgent?.manifest),
    [selectedAgent]
  );
  const runtime = useMemo(
    () => agentRuntimeSummary(selectedAgent?.manifest),
    [selectedAgent]
  );

  const sessions = useInfiniteQuery({
    queryKey: ["sessions", agent],
    queryFn: ({ pageParam }) => api.sessions(agent, { limit: 50, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) =>
      lastPage.length === 50 ? pages.length * 50 : undefined,
    enabled: Boolean(agent)
  });
  const sessionItems = useMemo(
    () => sessions.data?.pages.flatMap((page) => page) || [],
    [sessions.data]
  );

  useEffect(() => {
    if (requestedAgentKnown && agent !== requestedAgent) {
      setAgent(requestedAgent);
      setSelected(null);
    }
  }, [agent, requestedAgent, requestedAgentKnown]);

  useEffect(() => {
    if (!agent && agents.length > 0 && !requestedAgentKnown) {
      const firstAgent = agents[0].name;
      setSearchParams({ agent: firstAgent }, { replace: true });
      setAgent(agents[0].name);
    }
  }, [agent, agents, requestedAgentKnown, setSearchParams]);

  useEffect(() => {
    if (!sessions.data) return;
    if (requestedSessionId) {
      const requestedSession = sessionItems.find(
        (session) => session.session_id === requestedSessionId
      );
      if (requestedSession && selected?.session_id !== requestedSession.session_id) {
        setSelected(requestedSession);
        return;
      }
      if (!requestedSession && sessions.hasNextPage && !sessions.isFetchingNextPage) {
        void sessions.fetchNextPage();
        return;
      }
    }
    if (!selected && sessionItems.length > 0) {
      setSelected(sessionItems[0]);
    }
  }, [
    requestedSessionId,
    selected,
    sessionItems,
    sessions.data,
    sessions.fetchNextPage,
    sessions.hasNextPage,
    sessions.isFetchingNextPage
  ]);

  const history = useInfiniteQuery({
    queryKey: ["history", agent, selected?.session_id],
    queryFn: ({ pageParam }) =>
      api.history(agent, selected!.session_id, {
        beforeId: pageParam || undefined,
        limit: 100
      }),
    initialPageParam: "",
    getNextPageParam: (lastPage) =>
      lastPage.length === 100 ? lastPage[0]?.message_id : undefined,
    enabled: Boolean(agent && selected),
    refetchInterval: 2500
  });
  const historyMessages = useMemo(
    () =>
      history.data?.pages
        .slice()
        .reverse()
        .flatMap((page) => page) || [],
    [history.data]
  );
  const sessionHealth = useQuery({
    queryKey: ["session-health", agent, selected?.session_id],
    queryFn: () => api.sessionHealth(agent, selected!.session_id),
    enabled: Boolean(agent && selected),
    refetchInterval: 5000
  });
  const historyItems = useMemo(
    () =>
      historyMessages.map((item) => {
        if (!item.run_id || !streamedEvents[item.run_id]) return item;
        return { ...item, latest_event: streamedEvents[item.run_id] };
      }),
    [historyMessages, streamedEvents]
  );
  const activeRunIds = useMemo(
    () =>
      Array.from(
        new Set(
          historyItems
            .filter((item) => item.run_id && isActiveRunStatus(item.run_status))
            .map((item) => item.run_id as string)
        )
      ),
    [historyItems]
  );
  const activeRunCursors = useMemo(
    () =>
      activeRunIds.map((runId) => ({
        runId,
        afterId: historyItems.find((item) => item.run_id === runId)?.latest_event?.id
      })),
    [activeRunIds, historyItems]
  );
  const activeRunKey = activeRunIds.join("|");
  const filteredHistory = useMemo(
    () =>
      historyItems.filter((item) => {
        if (historyFilter === "active") return isActiveRunStatus(item.run_status);
        if (historyFilter === "attention") return isAttentionRunStatus(item.run_status);
        if (historyFilter === "artifacts") return Boolean(item.artifact_count);
        return true;
      }),
    [historyFilter, historyItems]
  );
  const latestRunMessage = useMemo(
    () => [...historyItems].reverse().find((item) => item.run_id),
    [historyItems]
  );
  const selectedRunMessage = useMemo(() => {
    const explicit = historyItems.find(
      (item) => item.message_id === selectedMessageId && item.run_id
    );
    return explicit || latestRunMessage;
  }, [historyItems, latestRunMessage, selectedMessageId]);
  const activeRunCount = useMemo(
    () => historyItems.filter((item) => isActiveRunStatus(item.run_status)).length,
    [historyItems]
  );

  // Only an explicit inspection should pin an older turn.
  useEffect(() => {
    setSelectedMessageId(null);
  }, [selected?.session_id]);

  useEffect(() => {
    if (!activeRunCursors.length || !agent || !selected?.session_id) return;
    setStreamStatuses((current) => {
      const next = { ...current };
      for (const { runId } of activeRunCursors) {
        const previous = next[runId];
        if (!previous || previous.status === "degraded") {
          next[runId] = {
            status: "connecting",
            message: "Opening live turn event stream...",
            lastEventAt: previous?.lastEventAt,
            liveEventCount: previous?.liveEventCount || 0
          };
        }
      }
      return next;
    });
    const controllers = activeRunCursors.map(({ runId, afterId }) =>
      streamRunEvents(
        runId,
        (event) => {
          setStreamedEvents((current) => ({ ...current, [runId]: event }));
          setStreamStatuses((current) => {
            const previous = current[runId];
            return {
              ...current,
              [runId]: {
                status: "live",
                message: "Receiving live turn events from the API gateway.",
                lastEventAt: event.timestamp,
                liveEventCount: (previous?.liveEventCount || 0) + 1
              }
            };
          });
          queryClient.invalidateQueries({
            queryKey: ["history", agent, selected.session_id]
          });
          queryClient.invalidateQueries({
            queryKey: ["session-health", agent, selected.session_id]
          });
          queryClient.invalidateQueries({ queryKey: ["events", runId] });
          queryClient.invalidateQueries({ queryKey: ["artifacts", runId] });
          queryClient.invalidateQueries({ queryKey: ["runs"] });
        },
        () =>
          setStreamStatuses((current) => {
            const previous = current[runId];
            return {
              ...current,
              [runId]: {
                status: "degraded",
                message:
                  "Live turn stream degraded. Persisted events still refresh from the API.",
                lastEventAt: previous?.lastEventAt,
                liveEventCount: previous?.liveEventCount || 0
              }
            };
          }),
        () =>
          setStreamStatuses((current) => {
            const previous = current[runId];
            return {
              ...current,
              [runId]: {
                status: "connected",
                message: "Turn stream connected. Waiting for runtime events.",
                lastEventAt: previous?.lastEventAt,
                liveEventCount: previous?.liveEventCount || 0
              }
            };
          }),
        { afterId }
      )
    );
    return () => controllers.forEach((controller) => controller.abort());
  }, [activeRunKey, agent, queryClient, selected?.session_id]);
  const create = useMutation({
    mutationFn: () => api.createSession(agent),
    onSuccess: (session) => {
      setSelected(session);
      setSearchParams(
        { agent, session_id: session.session_id },
        { replace: true }
      );
      queryClient.invalidateQueries({ queryKey: ["sessions", agent] });
    }
  });
  const followLatest = useRef(true);
  const send = useMutation({
    mutationFn: () => api.message(agent, selected!.session_id, message),
    onSuccess: () => {
      setMessage("");
      setSelectedMessageId(null);
      followLatest.current = true;
      queryClient.invalidateQueries({ queryKey: ["history", agent, selected?.session_id] });
      queryClient.invalidateQueries({ queryKey: ["session-health", agent, selected?.session_id] });
      queryClient.invalidateQueries({ queryKey: ["runs"] });
    }
  });
  const retry = useMutation({
    mutationFn: (text: string) => api.message(agent, selected!.session_id, text),
    onSuccess: () => {
      setSelectedMessageId(null);
      followLatest.current = true;
      queryClient.invalidateQueries({ queryKey: ["history", agent, selected?.session_id] });
      queryClient.invalidateQueries({ queryKey: ["session-health", agent, selected?.session_id] });
      queryClient.invalidateQueries({ queryKey: ["runs"] });
    }
  });
  const cancelRun = useMutation({
    mutationFn: (runId: string) => api.cancelRun(runId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["history", agent, selected?.session_id] });
      queryClient.invalidateQueries({ queryKey: ["session-health", agent, selected?.session_id] });
      queryClient.invalidateQueries({ queryKey: ["runs"] });
    }
  });

  const diagnostics = useRef<HTMLDetailsElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const lastMessage = filteredHistory[filteredHistory.length - 1]?.message_id;

  useLayoutEffect(() => {
    followLatest.current = true;
  }, [selected?.session_id, historyFilter]);

  useLayoutEffect(() => {
    const node = transcript.current;
    if (!node) return;
    if (followLatest.current) node.scrollTop = node.scrollHeight;
  }, [selected?.session_id, historyFilter, lastMessage]);

  useLayoutEffect(() => {
    const node = transcript.current;
    if (!node) return;
    // A reply can reflow after fonts load, or when the viewport changes.
    const observer = new ResizeObserver(() => {
      if (followLatest.current) node.scrollTop = node.scrollHeight;
    });
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    return () => observer.disconnect();
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (canOperate && selected && !send.isPending && message.trim()) send.mutate();
  }

  function selectSession(session: AgentSession) {
    setSelected(session);
    setSelectedMessageId(null);
    if (agent) {
      setSearchParams(
        { agent, session_id: session.session_id },
        { replace: true }
      );
    }
  }

  return (
    <div className="agent-layout grid items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <Panel
        title="Sessions"
        action={
          <button
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors disabled:opacity-50"
            onClick={() => create.mutate()}
            disabled={!canOperate || !agent || create.isPending}
          >
            <Play className="h-3 w-3" />
            New Session
          </button>
        }
      >
        <div className="space-y-4 p-4">
          {!canOperate && (
            <PermissionNotice minimumRole="operator" action="Creating sessions and messaging agents" />
          )}
          {workloads.error && (
            <ErrorMessage
              error={workloads.error}
              fallback="Unable to load agent workloads."
            />
          )}
          {sessions.error && (
            <ErrorMessage
              error={sessions.error}
              fallback="Unable to load agent sessions."
            />
          )}
          {create.error && (
            <ErrorMessage
              error={create.error}
              fallback="Unable to create agent session."
            />
          )}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="agent-picker" className="text-xs font-bold text-slate-400">Select Agent</label>
              {canAdmin && <NewModelAgent onCreated={(name) => {
                setAgent(name);
                setSelected(null);
                setSelectedMessageId(null);
                setMessage("");
                setSearchParams({ agent: name }, { replace: true });
              }} />}
            </div>
            <select
              className="w-full rounded-lg border border-slate-800 bg-inset px-3 py-2 text-xs text-slate-200 focus:border-slate-700 outline-none"
              id="agent-picker" value={agent}
              onChange={(event) => {
                const nextAgent = event.target.value;
                setAgent(nextAgent);
                setSelected(null);
                setSearchParams(nextAgent ? { agent: nextAgent } : {}, { replace: true });
              }}
            >
              <option value="">Select agent...</option>
              {agents.map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 max-h-32 lg:max-h-[360px] overflow-y-auto pr-1">
            {workloads.data && agents.length === 0 && (
              <div className="rounded-lg border border-dashed border-slate-800 bg-inset/40 p-4 text-center">
                <div className="text-xs font-semibold text-slate-300">
                  No agent workloads yet
                </div>
                <Link
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-600"
                  to="/"
                >
                  <Plus className="h-3 w-3" />
                  Create agent workload
                </Link>
              </div>
            )}
            {sessionItems.map((session) => (
              <button
                aria-pressed={selected?.session_id === session.session_id}
                key={session.session_id}
                className={`block w-full rounded-lg border px-3.5 py-2.5 text-left transition-all ${
                  selected?.session_id === session.session_id
                    ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-400"
                    : "border-slate-800/80 bg-panel/20 text-slate-300 hover:bg-slate-800/30"
                }`}
                onClick={() => selectSession(session)}
              >
                <div className="flex justify-between items-center">
                  <span className="block font-mono text-xs font-semibold">{session.session_id.slice(0, 8)}</span>
                  <span className="text-xs text-slate-500 font-medium">{formatDate(session.created_at).split(",")[1]?.trim() || "-"}</span>
                </div>
                <span className="block text-xs text-slate-500 mt-0.5">{formatDate(session.created_at).split(",")[0]}</span>
              </button>
            ))}
            {sessions.data && sessionItems.length === 0 && agent && (
              <div className="rounded-lg border border-dashed border-slate-800 bg-inset/40 p-4 text-center">
                <div className="text-xs font-semibold text-slate-300">No sessions yet</div>
                <button
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-600 disabled:opacity-50"
                  onClick={() => create.mutate()}
                  disabled={!canOperate || create.isPending}
                >
                  <Play className="h-3 w-3" />
                  Start session
                </button>
              </div>
            )}
            {!agent && (
              <div className="text-center py-6 text-xs text-slate-500">Choose an agent workload</div>
            )}
            {sessions.hasNextPage && (
              <button
                className="w-full rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800/60 disabled:opacity-50"
                disabled={sessions.isFetchingNextPage}
                onClick={() => sessions.fetchNextPage()}
                type="button"
              >
                {sessions.isFetchingNextPage ? "Loading sessions..." : "Load older sessions"}
              </button>
            )}
          </div>

          <details className="disclosure">
            <summary>Channels and permissions</summary>
          <div className="space-y-3 border-t border-slate-800 pt-4">
            <span className="block text-xs font-bold tracking-normal text-slate-400">Channels</span>
            <div className="rounded-lg border border-slate-800 bg-inset/60 p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold tracking-normal text-slate-500">MoiraWeave</span>
                <span className="text-xs text-slate-500">API Gateway</span>
              </div>
              <ChannelPills channels={channels.exposed} empty="No declared channels" tone="emerald" />
            </div>
            <div className="rounded-lg border border-slate-800 bg-inset/60 p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold tracking-normal text-slate-500">Runtime-Owned</span>
                <span className="text-xs text-slate-500">External</span>
              </div>
              <ChannelPills channels={channels.externalOwned} empty="None" tone="amber" />
            </div>
          </div>

          {selectedAgent && (
            <AgentRuntimeBoundarySummary
              externalChannels={channels.externalOwned}
              runtime={runtime}
            />
          )}
          </details>
        </div>
      </Panel>

      <Panel
        title={selected ? `Chat Session: ${selected.session_id.slice(0, 8)}` : "Chat Workspace"}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {selected && canAdmin && profile.data?.credential_type === "jwt" &&
              ["ollama", "openai"].includes(model?.adapter ?? "") && (
                <DocumentDialog key={`document-${selected.session_id}`} agent={agent} session={selected.session_id}
                  tools={Boolean(model?.runtimeRequirements?.mcp?.enabled)} />
            )}
            {selected && canAdmin && profile.data?.credential_type === "jwt" && (
              <ScheduleDialog key={selected.session_id} agent={agent} session={selected.session_id} />
            )}
            <select
              className="rounded-lg border border-slate-800 bg-inset px-2.5 py-1.5 text-xs font-semibold text-slate-300 outline-none focus:border-slate-700 disabled:opacity-50"
              disabled={!selected || historyItems.length === 0}
              onChange={(event) => setHistoryFilter(event.target.value as HistoryFilter)}
              aria-label="Filter messages" value={historyFilter}
            >
              <option value="all">All messages</option>
              <option value="active">Active runs</option>
              <option value="attention">Needs attention</option>
              <option value="artifacts">With artifacts</option>
            </select>
          </div>
        }
      >
        <div className="conversation">
          {isDemoAgent(selectedAgent?.manifest) && (
            <p className="border-b border-line px-4 py-2 text-sm text-slate-400">
              <strong className="font-medium text-emerald-300">Demo agent</strong> · Echoes your message and records a sample artifact. No AI model is connected.
            </p>
          )}
          {selected && <AgentSessionHealthSummary health={sessionHealth.data} loading={sessionHealth.isLoading} />}
          <div
            ref={transcript}
            className="transcript"
            role="log"
            aria-label="Conversation"
            onScroll={({ currentTarget: node }) => {
              followLatest.current = node.scrollHeight - node.clientHeight - node.scrollTop < 36;
            }}
          >
            <div className="transcript-content">
              {history.error && (
                <ErrorMessage
                  error={history.error}
                  fallback="Unable to load agent message history."
                />
              )}
              {sessionHealth.error && (
                <ErrorMessage
                  error={sessionHealth.error}
                  fallback="Unable to load session health."
                />
              )}
              {send.error && (
                <ErrorMessage error={send.error} fallback="Unable to send message." />
              )}
              {retry.error && (
                <ErrorMessage error={retry.error} fallback="Unable to retry message." />
              )}
              {cancelRun.error && (
                <ErrorMessage error={cancelRun.error} fallback="Unable to cancel run." />
              )}
              {history.hasNextPage && (
                <button
                  className="w-full rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800/60 disabled:opacity-50"
                  disabled={history.isFetchingNextPage}
                  onClick={() => history.fetchNextPage()}
                  type="button"
                >
                  {history.isFetchingNextPage ? "Loading messages..." : "Load earlier messages"}
                </button>
              )}
              {filteredHistory.map((item, index) => (
                <MessageBubble
                  key={item.message_id}
                  message={item}
                  hasReply={item.role === "user" && !!item.run_id && filteredHistory[index + 1]?.run_id === item.run_id}
                  selected={selectedRunMessage?.message_id === item.message_id}
                  onCancel={canOperate ? (runId) => cancelRun.mutate(runId) : undefined}
                  onInspect={(message) => {
                    setSelectedMessageId(message.message_id);
                    if (diagnostics.current) {
                      diagnostics.current.open = true;
                      diagnostics.current.scrollIntoView({ block: "nearest" });
                    }
                  }}
                  onRetry={canOperate ? (text) => retry.mutate(text) : undefined}
                />
              ))}
              {!selected && (
                <div className="flex flex-col items-center justify-center h-full py-16 text-center text-slate-500">
                  <Bot className="h-10 w-10 text-slate-700 mb-2" />
                  <p className="text-sm font-semibold">Ready for Conversation</p>
                  <p className="text-xs text-slate-600 max-w-xs mt-1">
                    {agent
                      ? "Start a session to send your first message."
                      : "Create or select an agent workload to start chatting."}
                  </p>
                  <div className="mt-4">
                    {agent ? (
                      <button
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-600 disabled:opacity-50"
                        onClick={() => create.mutate()}
                        disabled={!canOperate || create.isPending}
                      >
                        <Play className="h-3.5 w-3.5" />
                        Start session
                      </button>
                    ) : (
                      <Link
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-600"
                        to="/"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Create agent workload
                      </Link>
                    )}
                  </div>
                </div>
              )}
              {selected && historyMessages.length === 0 && (
                <div className="flex flex-col items-center justify-center py-16 text-center text-slate-500">
                  <MessageSquare className="h-8 w-8 text-slate-800 mb-1.5" />
                  <p className="text-xs font-medium">Send your first message.</p>
                </div>
              )}
              {selected && historyItems.length > 0 && filteredHistory.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-800 bg-inset/40 p-6 text-center text-xs text-slate-500">
                  No messages match this filter.
                </div>
              )}
            </div>
          </div>

          <form className="flex gap-3 border-t border-slate-800/80 bg-panel/40 p-4" onSubmit={submit}>
            <input
              className="min-w-0 flex-1 rounded-lg border border-slate-800 bg-inset px-4 py-2.5 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-slate-700 transition-colors"
              aria-label="Message" value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={selected ? `Message ${agent}...` : "Select a session"}
              disabled={!canOperate || !selected}
            />
            <button
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 px-4 py-2 text-xs font-semibold text-slate-950 disabled:bg-slate-800 disabled:text-slate-600 transition-all shrink-0"
              disabled={!canOperate || !selected || send.isPending || !message.trim()}
            >
              <Send className="h-3.5 w-3.5" />
              <span>{send.isPending ? "Sending…" : "Send"}</span>
            </button>
          </form>
          {selectedRunMessage && (
            <details className="disclosure border-t border-line px-4" ref={diagnostics}>
              <summary>Run details · {selectedRunMessage.run_id?.slice(0, 8)}</summary>
              <div className="space-y-3 pb-4">
            <AgentRunSummary
              message={selectedRunMessage}
              activeRunCount={activeRunCount}
              canOperate={canOperate}
              onCancel={(runId) => cancelRun.mutate(runId)}
              onRetry={(text) => retry.mutate(text)}
            />
            <AgentTurnDetails
              message={selectedRunMessage}
              stream={
                selectedRunMessage?.run_id
                  ? streamStatuses[selectedRunMessage.run_id]
                  : undefined
              }
            />
              </div>
            </details>
          )}
        </div>
      </Panel>
    </div>
  );
}

function AgentRuntimeBoundarySummary({
  externalChannels,
  runtime
}: {
  externalChannels: string[];
  runtime: ReturnType<typeof agentRuntimeSummary>;
}) {
  return (
    <div className="space-y-3 border-t border-slate-800 pt-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-sky-400" />
        <span className="block text-xs font-bold tracking-normal text-slate-400">
          Runtime Boundary
        </span>
      </div>
      <div className="grid gap-2">
        {runtime.fields.map((field) => (
          <div
            key={field.label}
            className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-inset/60 px-3 py-2"
          >
            <span className="text-xs font-semibold tracking-normal text-slate-500">
              {field.label}
            </span>
            <span className="min-w-0 break-words text-right font-mono text-xs text-slate-300">
              {field.value}
            </span>
          </div>
        ))}
      </div>
      {runtime.boundaryLabels.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {runtime.boundaryLabels.map((label) => (
            <span
              key={label}
              className="rounded-md border border-sky-500/20 bg-sky-500/10 px-2 py-1 font-mono text-xs font-semibold text-sky-300"
            >
              {label}
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {runtime.capabilities.map((capability) => (
          <span
            key={capability.label}
            className={`rounded-md border px-2 py-1 text-xs font-semibold ${
              capability.enabled
                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                : "border-slate-800 bg-slate-900/40 text-slate-500"
            }`}
          >
            {capability.label}: {capability.enabled ? "runtime" : "off"}
          </span>
        ))}
      </div>
      {externalChannels.length > 0 && (
        <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-100">
          <span className="font-semibold text-amber-200">External-owned channels:</span>{" "}
          {externalChannels.join(", ")} stay in the agent runtime. MoiraWeave
          supervises health, runs, and artifacts through the adapter when the
          runtime exposes them.
        </div>
      )}
    </div>
  );
}

function AgentSessionHealthSummary({
  health,
  loading
}: {
  health?: AgentSessionHealth;
  loading: boolean;
}) {
  if (!health && !loading) return null;
  const status = health?.status || "checking";

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-2.5 text-xs text-slate-400">
      <span className="flex items-center gap-2"><span className="sr-only">Session Health</span><StateBadge state={status} /></span>
      <span>{health?.message_count ?? "–"} messages</span>
      <span className="flex items-center gap-2">Latest Run <StateBadge state={health?.latest_run_status || "none"} /></span>
    </div>
  );
}

function AgentRunSummary({
  message,
  activeRunCount,
  canOperate,
  onCancel,
  onRetry
}: {
  message?: AgentMessage;
  activeRunCount: number;
  canOperate: boolean;
  onCancel: (runId: string) => void;
  onRetry: (text: string) => void;
}) {
  if (!message?.run_id) return null;
  const canCancel = canOperate && isActiveRunStatus(message.run_status);
  const canRetry = canOperate && message.role === "user";
  return (
    <div className="rounded-xl border border-slate-800 bg-panel/70 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-400" />
            <span className="text-xs font-bold tracking-normal text-slate-400">
              Run Activity
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-900/60 px-2 py-0.5 text-xs font-semibold text-slate-400">
              Focused Turn
            </span>
            {activeRunCount > 0 && (
              <span className="rounded-full border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-xs font-semibold text-sky-300">
                {activeRunCount} active
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              className="font-mono text-xs font-semibold text-sky-300 underline-offset-2 hover:underline"
              to={`/runs/${message.run_id}`}
            >
              {message.run_id.slice(0, 8)}
            </Link>
            {message.run_status && <StateBadge state={message.run_status} />}
            <span className="text-xs text-slate-500">
              {formatDate(message.latest_event?.timestamp || message.created_at)}
            </span>
          </div>
          {message.latest_event && (
            <p className="mt-2 text-xs text-slate-400">
              {message.latest_event.type}: {message.latest_event.message}
            </p>
          )}
          <div className="mt-3 rounded-lg border border-slate-800 bg-canvas px-3 py-2">
            <div className="mb-1 text-xs font-bold tracking-normal text-slate-500">
              Message
            </div>
            <p className="line-clamp-3 whitespace-pre-wrap text-xs text-slate-300">
              {message.message}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800/60"
            to={`/runs/${message.run_id}`}
          >
            <Activity className="h-3.5 w-3.5" />
            Open Run
          </Link>
          <Link
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800/60"
            to={`/artifacts?run_id=${encodeURIComponent(message.run_id)}`}
          >
            <Archive className="h-3.5 w-3.5" />
            Artifacts
            {message.artifact_count ? ` (${message.artifact_count})` : ""}
          </Link>
          {canCancel && (
            <button
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/15"
              onClick={() => onCancel(message.run_id!)}
              type="button"
            >
              <CircleStop className="h-3.5 w-3.5" />
              Cancel
            </button>
          )}
          {canRetry && (
            <button
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800/60"
              onClick={() => onRetry(message.message)}
              type="button"
            >
              <RefreshCcw className="h-3.5 w-3.5" />
              Retry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
