import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, type ScheduleInput } from "../api";
import { ErrorMessage } from "./common";

const field = "mt-1.5 block w-full rounded-md border border-slate-700 bg-inset px-3 py-2 text-sm text-slate-100";

function localTime(value?: string) {
  const date = value && Date.parse(value) > Date.now() ? new Date(value) : new Date(Date.now() + 300000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

export function ScheduleDialog({ agent, session, label }: { agent: string; session: string; label?: string }) {
  const heading = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [remove, setRemove] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const cache = useQueryClient();
  const queryKey = ["schedule", agent, session];
  const query = useQuery({
    queryKey, queryFn: () => api.schedule(agent, session), retry: false,
    enabled: !label || open,
    refetchInterval: open ? 5000 : 30000
  });
  const item = query.data;
  const change = useMutation({
    mutationFn: (action: ScheduleInput | "pause" | "delete") => api.changeSchedule(agent, session, action),
    onMutate: () => cache.cancelQueries({ queryKey }),
    onSuccess: (result, action) => {
      cache.setQueryData(queryKey, result);
      void cache.invalidateQueries({ queryKey: ["schedules"] });
      if (label || action !== "pause") dialog.current?.close();
    }
  });
  return (
    <>
      <button type="button" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-emerald-300"
        onClick={() => {
          change.reset();
          setInvalid(false);
          setRemove(false);
          setOpen(true);
          dialog.current?.showModal();
        }}>
        {!label && <CalendarClock size={15} className={item?.state === "active" ? "text-emerald-400" : ""} />}
        {label ?? (item?.state === "active" ? "Scheduled" : "Schedule")}
      </button>
      <dialog ref={dialog} onClose={() => setOpen(false)} aria-labelledby={heading}
        className="m-auto w-[min(460px,92vw)] rounded-xl border border-slate-700 bg-panel text-slate-100 backdrop:bg-black/60">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={heading} className="font-semibold">Schedule a message</h2>
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}><X size={18} /></button>
        </header>
        {open && <div className="space-y-4 p-5 text-sm">
          {query.isLoading && <p>Loading schedule…</p>}
          {query.error && <ErrorMessage error={query.error} fallback="Cannot load the schedule." />}
          {item && <div className="space-y-1 text-xs text-slate-300">
            <p className="font-medium capitalize">{item.state}</p>
            {item.state === "active" && <p>Next message · {new Date(item.next_at).toLocaleString()}</p>}
            {item.state === "failed" && <p>Dispatch failed. Check access and session status before rescheduling.</p>}
            {item.state === "dispatching" && <p>Check the chat before rescheduling an interrupted delivery.</p>}
            {item.last_run_id && <Link className="block text-emerald-400" to={`/runs/${item.last_run_id}`}>View last run</Link>}
          </div>}
          {change.error && <ErrorMessage error={change.error} fallback="Schedule update failed." />}
          {remove ? (
            <div className="space-y-4">
              <p>Delete this schedule? Messages already sent will stay in the chat.</p>
              <div className="flex justify-end gap-4">
                <button onClick={() => setRemove(false)}>Cancel</button>
                <button disabled={change.isPending} className="text-red-300" onClick={() => change.mutate("delete")}>Delete schedule</button>
              </div>
            </div>
          ) : !query.error && query.isSuccess && (
            <form key={item?.state ?? "new"} className="space-y-4" onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const date = new Date(String(data.get("start")));
              const message = String(data.get("message")).trim();
              if (!message || !(date.getTime() > Date.now())) { setInvalid(true); return; }
              setInvalid(false);
              change.mutate({ message, next_at: date.toISOString(), every_minutes: Number(data.get("interval")) || null });
            }}>
              <label className="block">Message for {agent}
                <textarea className={field} name="message" rows={3} required maxLength={8000} defaultValue={item?.message} />
              </label>
              <label className="block">Send at · {Intl.DateTimeFormat().resolvedOptions().timeZone}
                <input type="datetime-local" step="1" className={field} name="start" required defaultValue={localTime(item?.next_at)} />
              </label>
              <label className="block">Repeat
                <select className={field} name="interval" defaultValue={item?.every_minutes ?? 0}>
                  <option value="0">Once</option>
                  <option value="15">Every 15 minutes</option>
                  <option value="60">Every hour</option>
                  <option value="1440">Every 24 hours</option>
                  <option value="10080">Every 7 days</option>
                  {item?.every_minutes && ![15,60,1440,10080].includes(item.every_minutes) &&
                    <option value={item.every_minutes}>Every {item.every_minutes} minutes</option>}
                </select>
              </label>
              <p className="text-xs text-slate-400">Messages use this chat’s history and tools. Missed intervals run once when the gateway returns.</p>
              {invalid && <p role="alert" className="text-red-300">Enter a message and choose a future time.</p>}
              <footer className="flex flex-wrap items-center justify-end gap-3">
                {item && <button type="button" disabled={change.isPending} className="mr-auto text-red-300" onClick={() => setRemove(true)}>Delete</button>}
                {item?.state === "active" && <button type="button" disabled={change.isPending} onClick={() => change.mutate("pause")}>Pause</button>}
                <button type="submit" disabled={change.isPending} className="rounded-md bg-emerald-400 px-4 py-2 font-semibold text-slate-950">
                  {item?.state === "paused" ? "Resume" : "Save schedule"}
                </button>
              </footer>
            </form>
          )}
        </div>}
      </dialog>
    </>
  );
}
