import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Pause, Search } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, type ScheduleOverview } from "../api";
import { ScheduleDialog } from "../components/ScheduleDialog";
import { ErrorMessage, StateBadge } from "../components/common";
import { formatDate } from "../utils";

const pageSize = 20;
const field = "rounded-lg border border-line bg-inset px-3 py-2 text-sm text-slate-200";
const intervals: Record<number, string> = { 60: "Hourly", 1440: "Every 24 hours", 10080: "Every 7 days" };

export function Schedules() {
  const [agent, setAgent] = useState("");
  const [state, setState] = useState("all");
  const [offset, setOffset] = useState(0);
  const query = useQuery({
    queryKey: ["schedules", agent, state, offset],
    queryFn: () => api.schedules(agent, state, pageSize + 1, offset),
    refetchInterval: 15000,
    retry: 1
  });
  const rows = query.data?.slice(0, pageSize);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <label className="relative">
            <Search size={15} className="absolute left-3 top-3 text-slate-500" />
            <input aria-label="Filter by agent" placeholder="Find an agent" maxLength={120}
              className={field + " w-full pl-9"} value={agent}
              onChange={event => { setAgent(event.target.value); setOffset(0); }} />
          </label>
          <select className={field} aria-label="Schedule status" value={state}
            onChange={event => { setState(event.target.value); setOffset(0); }}>
            <option value="all">All schedules</option>
            <option value="attention">Needs attention</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="failed">Dispatch failed</option>
            <option value="dispatching">Dispatching</option>
            <option value="completed">Completed</option>
          </select>
        </div>
        <span className="text-xs text-slate-400">Local time · {Intl.DateTimeFormat().resolvedOptions().timeZone}</span>
      </div>
      {state === "attention" && <p className="text-sm text-slate-400">
        Includes failed deliveries, dispatches pending for over five minutes, and failed or lost runs.
      </p>}
      {query.error && <ErrorMessage error={query.error} fallback="Cannot load schedules." />}
      {query.isLoading && <p role="status">Loading schedules…</p>}
      {rows && !rows.length && !query.error && (
        <div className="panel p-8 text-center text-sm text-slate-400">
          {agent || state !== "all" || offset ? "No schedules match this view." :
            <>Open a conversation in <Link className="text-emerald-300" to="/agents">Agents</Link> and choose Schedule to send a message later.</>}
        </div>
      )}
      {!!rows?.length && <section className="panel divide-y divide-slate-800" aria-label="My schedules">
        {rows.map(item => <ScheduleRow key={item.session_id} item={item} />)}
      </section>}
      {(offset > 0 || (query.data?.length ?? 0) > pageSize) && (
        <div className="flex items-center justify-end gap-4 text-sm">
          <button disabled={!offset} className="disabled:opacity-40" onClick={() => setOffset(offset - pageSize)}>Previous</button>
          <span>Page {offset / pageSize + 1}</span>
          <button disabled={(query.data?.length ?? 0) <= pageSize} className="disabled:opacity-40" onClick={() => setOffset(offset + pageSize)}>Next</button>
        </div>
      )}
    </div>
  );
}

function ScheduleRow({ item }: { item: ScheduleOverview }) {
  const cache = useQueryClient();
  const { agent_name: agent, session_id: session, every_minutes: repeat } = item;
  const pause = useMutation({
    mutationFn: () => api.changeSchedule(agent, session, "pause"),
    onSuccess: result => cache.setQueryData(["schedule", agent, session], result),
    onSettled: () => cache.invalidateQueries({ queryKey: ["schedules"] })
  });
  return (
    <article className="grid items-center gap-4 p-5 text-sm lg:grid-cols-[minmax(0,1fr)_13rem_11rem_8rem]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link className="inline-flex items-center gap-1 break-all font-semibold text-emerald-300 hover:underline"
            to={`/agents?agent=${encodeURIComponent(agent)}&session_id=${session}`}>
            {agent}<ArrowUpRight size={14} />
          </Link>
          <StateBadge state={item.state} />
        </div>
        <p className="mt-2 line-clamp-2 break-words text-slate-300">{item.message}</p>
        {item.needs_attention && <p className="mt-2 text-xs text-amber-300">
          {item.state === "failed" ? "Dispatch failed. Check session access." :
            item.state === "dispatching" ? "Delivery unconfirmed. Check the conversation." : "Check the last run."}
        </p>}
      </div>
      <div>
        <p>{repeat ? intervals[repeat] || `Every ${repeat} minutes` : "Once"}</p>
        <p className="mt-1 text-xs text-slate-400">{item.state === "active" ? `Next · ${formatDate(item.next_at)}` : "No upcoming delivery"}</p>
      </div>
      <div>
        {item.last_run_id ? <Link className="inline-flex items-center gap-2 hover:underline" to={`/runs/${item.last_run_id}`}>
          Last run {item.last_run_status && <StateBadge state={item.last_run_status} />}
        </Link> : <span className="text-slate-400">No runs yet</span>}
        {item.last_at && <p className="mt-1 text-xs text-slate-400">Attempt · {formatDate(item.last_at)}</p>}
      </div>
      <div className="flex items-center gap-4 text-xs lg:justify-end">
        {item.state === "active" && <button className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
          disabled={pause.isPending} onClick={() => pause.mutate()}><Pause size={13} />Pause</button>}
        <ScheduleDialog agent={agent} session={session} label={item.state === "paused" ? "Resume…" : "Edit"} />
      </div>
      {pause.error && <div className="lg:col-span-4"><ErrorMessage error={pause.error} fallback="Cannot pause schedule." /></div>}
    </article>
  );
}
