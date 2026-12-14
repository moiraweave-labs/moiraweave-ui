import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { api, type WorkloadInfo } from "../api";
import { ErrorMessage } from "./common";

const field = "mt-1.5 block w-full rounded-md border border-slate-700 bg-inset px-3 py-2 text-sm font-normal text-slate-100";

export function NewModelAgent({ onCreated }: { onCreated: (name: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const cache = useQueryClient();
  const providers = useQuery({
    queryKey: ["model-providers"], queryFn: api.modelProviders, enabled: open, retry: false
  });
  const create = useMutation({
    mutationFn: api.createModelAgent,
    onSuccess: (agent) => {
      cache.setQueryData<WorkloadInfo[]>(["workloads"], (items = []) => [
        ...items.filter((item) => item.name !== agent.name), agent
      ]);
      cache.invalidateQueries({ queryKey: ["workloads"] });
      onCreated(agent.name);
      dialog.current?.close();
    }
  });

  return (
    <>
      <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:underline"
        onClick={() => { create.reset(); setOpen(true); dialog.current?.showModal(); }}>
        <Plus size={14} />New agent
      </button>
      <dialog ref={dialog} aria-labelledby="create-agent-title" onClose={() => setOpen(false)}
        onCancel={(event) => { if (create.isPending) event.preventDefault(); }}
        className="m-auto w-[min(460px,92vw)] rounded-xl border border-slate-700 bg-panel text-slate-100 shadow-xl backdrop:bg-black/60">
        <header className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="text-base font-semibold" id="create-agent-title">New agent</h2>
          <button type="button" aria-label="Close" disabled={create.isPending} onClick={() => dialog.current?.close()}><X size={18} /></button>
        </header>
        {open && <form className="space-y-4 p-5 text-sm" onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const read = (key: string) => String(fields.get(key) || "").trim();
          create.mutate({ name: read("name"), provider: read("provider"), model: read("model"), instructions: read("instructions") });
        }}>
          {providers.isLoading && <p role="status">Checking configured providers…</p>}
          {providers.error && <p role="alert">Could not load providers. Check that the gateway supports model agents.</p>}
          {providers.data?.length === 0 && <div className="space-y-3">
            <h3 className="font-semibold">Connect a model server first</h3>
            <p className="text-slate-300">Set <code>MOIRA_OLLAMA_URL</code> or <code>MOIRA_OPENAI_URL</code> in the gateway and worker environment. Restart both services, then reopen this form.</p>
          </div>}
          {!!providers.data?.length && <>
            <label className="block">Agent name
              <input className={field} name="name" required maxLength={63} pattern="[a-z][a-z0-9\-]{0,62}" placeholder="release-assistant" aria-describedby="name-hint" />
            </label>
            <p id="name-hint" className="!mt-1 text-xs text-slate-400">Start with a lowercase letter. Use lowercase letters, numbers and hyphens.</p>
            <label className="block">Provider
              <select name="provider" className={field} required>
                {providers.data.map((id) => <option key={id} value={id}>{id === "ollama" ? "Ollama" : "OpenAI compatible"}</option>)}
              </select>
            </label>
            <label className="block">Model ID
              <input className={field} name="model" required pattern=".*\S.*" maxLength={200} placeholder="Exact model ID on your server" />
            </label>
            <label className="block">Instructions <span className="text-slate-400">(optional)</span>
              <textarea name="instructions" className={field} rows={4} maxLength={8000} placeholder="Summarize changes for release notes. Flag breaking changes first." />
            </label>
            <p className="text-xs text-slate-400">The provider receives these instructions and up to 12 prior messages from this session. Keep credentials out of instructions.</p>
            {create.error && <ErrorMessage error={create.error} fallback="Unable to create the agent." />}
            <footer className="flex justify-end gap-3">
              <button type="button" disabled={create.isPending} onClick={() => dialog.current?.close()}>Cancel</button>
              <button type="submit" disabled={create.isPending} className="rounded-md bg-emerald-400 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50">{create.isPending ? "Creating…" : "Create agent"}</button>
            </footer>
          </>}
        </form>}
      </dialog>
    </>
  );
}
