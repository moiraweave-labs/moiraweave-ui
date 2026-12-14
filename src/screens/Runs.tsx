import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient
} from "@tanstack/react-query";
import { Play, RefreshCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import type { RunResponse } from "../api";
import { useAuthProfile } from "../auth";
import { COMMON_ENVIRONMENTS, SAMPLE_RUN_PAYLOAD } from "../constants";
import { isActiveRunStatus } from "../utils";
import {
  ErrorMessage,
  Panel,
  PermissionNotice
} from "../components/common";
import { RunsMetrics, RunsTable } from "../components/runs";

const RUNS_PAGE_SIZE = 50;

export function Runs() {
  const [composing, setComposing] = useState(false);
  const { canOperate } = useAuthProfile();
  const [searchParams, setSearchParams] = useSearchParams();
  const [workload, setWorkload] = useState(() => searchParams.get("workload_name") || "");
  const [env, setEnv] = useState(() => searchParams.get("env") || "");
  const [submitWorkload, setSubmitWorkload] = useState("");
  const [payloadDraft, setPayloadDraft] = useState(SAMPLE_RUN_PAYLOAD);
  const [submitted, setSubmitted] = useState<RunResponse | null>(null);
  const queryClient = useQueryClient();
  const workloads = useQuery({
    queryKey: ["workloads"],
    queryFn: api.workloads
  });
  const runs = useInfiniteQuery({
    queryKey: ["runs", workload, env],
    queryFn: ({ pageParam }) =>
      api.runs({
        workload_name: workload || undefined,
        env: env || undefined,
        limit: RUNS_PAGE_SIZE,
        offset: pageParam
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) =>
      lastPage.length === RUNS_PAGE_SIZE ? pages.length * RUNS_PAGE_SIZE : undefined,
    refetchInterval: 3000
  });
  const data = useMemo(
    () => runs.data?.pages.flatMap((page) => page) || [],
    [runs.data]
  );

  useEffect(() => {
    const next = new URLSearchParams();
    if (workload) next.set("workload_name", workload);
    if (env) next.set("env", env);
    setSearchParams(next, { replace: true });
  }, [env, setSearchParams, workload]);
  const submitRun = useMutation({
    mutationFn: () =>
      api.submitRun(
        submitWorkload,
        JSON.parse(payloadDraft) as Record<string, unknown>
      ),
    onSuccess: (response) => {
      setSubmitted(response);
      queryClient.invalidateQueries({ queryKey: ["runs"] });
    }
  });

  const metrics = useMemo(() => {
    const total = data.length;
    const active = data.filter((run) => isActiveRunStatus(run.status)).length;
    const succeeded = data.filter((run) => run.status === "succeeded").length;
    const failed = data.filter((run) => ["failed", "lost"].includes(run.status)).length;
    return { total, active, succeeded, failed };
  }, [data]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <RunsMetrics metrics={metrics} />
        <button className="primary" aria-expanded={composing} onClick={() => setComposing(!composing)}>
          {composing ? "Close editor" : "New run"}
        </button>
      </div>
      {composing && <Panel
        title="Submit Run"
        action={
          <button
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-all hover:bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-600"
            disabled={!canOperate || !submitWorkload || submitRun.isPending}
            onClick={() => submitRun.mutate()}
          >
            <Play className="h-3.5 w-3.5" />
            Submit
          </button>
        }
      >
        <div className="grid gap-4 p-5 lg:grid-cols-[280px_1fr]">
          <div className="space-y-4">
            {!canOperate && (
              <PermissionNotice minimumRole="operator" action="Submitting runs" />
            )}
            {workloads.error && (
              <ErrorMessage
                error={workloads.error}
                fallback="Unable to load workloads for run submission."
              />
            )}
            <div>
              <label className="mb-1.5 block text-xs font-bold tracking-normal text-slate-400">Workload</label>
              <select
                className="w-full rounded-lg border border-slate-800 bg-inset px-3 py-2 text-xs text-slate-200 outline-none focus:border-slate-700"
                value={submitWorkload}
                onChange={(event) => setSubmitWorkload(event.target.value)}
              >
                <option value="">Select workload...</option>
                {(workloads.data || []).map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="rounded-lg border border-slate-800/70 bg-inset/40 p-3">
              <span className="block text-xs font-bold tracking-normal text-slate-500">Last Submitted</span>
              {submitted ? (
                <Link
                  className="mt-1 block font-mono text-xs font-semibold text-sky-300 hover:underline"
                  to={`/runs/${submitted.run_id}`}
                >
                  {submitted.run_id.slice(0, 8)}
                </Link>
              ) : (
                <span className="mt-1 block text-xs text-slate-500">-</span>
              )}
            </div>
            {submitRun.error && (
              <ErrorMessage error={submitRun.error} fallback="Submit failed. Check JSON and workload state." />
            )}
          </div>
          <textarea
            className="min-h-44 w-full resize-y rounded-lg border border-slate-900 bg-canvas p-4 font-mono text-xs text-sky-400/90 outline-none focus:ring-1 focus:ring-slate-800"
            aria-label="Run payload" value={payloadDraft}
            onChange={(event) => setPayloadDraft(event.target.value)}
            spellCheck={false}
          />
        </div>
      </Panel>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid w-full gap-3 sm:grid-cols-[minmax(0,1fr)_180px] lg:max-w-2xl">
          <input
            className="w-full rounded-lg border border-slate-800 bg-panel pl-3.5 pr-10 py-2 text-sm text-slate-200 outline-none focus:border-slate-700"
            value={workload}
            onChange={(event) => setWorkload(event.target.value)}
            placeholder="Filter by workload name..."
          />
          <select
            className="w-full rounded-lg border border-slate-800 bg-panel px-3 py-2 text-sm text-slate-200 outline-none focus:border-slate-700"
            value={env}
            onChange={(event) => setEnv(event.target.value)}
            aria-label="Filter runs by environment"
          >
            <option value="">All environments</option>
            {COMMON_ENVIRONMENTS.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <button
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-panel hover:bg-slate-800 text-slate-400 transition-colors"
          onClick={() => runs.refetch()}
          title="Refresh runs"
        >
          <RefreshCcw className={`h-4.5 w-4.5 text-slate-400 ${runs.isFetching ? "animate-spin" : ""}`} />
        </button>
      </div>

      {runs.error ? (
        <Panel title="Run List">
          <div className="p-5">
            <ErrorMessage
              error={runs.error}
              fallback="Unable to load runs for the selected filters."
            />
          </div>
        </Panel>
      ) : (
        <RunsTable runs={data} />
      )}
      {runs.hasNextPage && (
        <div className="flex justify-center">
          <button
            className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-panel px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 disabled:text-slate-600"
            disabled={runs.isFetchingNextPage}
            onClick={() => runs.fetchNextPage()}
          >
            <RefreshCcw className={`h-3.5 w-3.5 ${runs.isFetchingNextPage ? "animate-spin" : ""}`} />
            {runs.isFetchingNextPage ? "Loading runs..." : "Load more runs"}
          </button>
        </div>
      )}
    </div>
  );
}
