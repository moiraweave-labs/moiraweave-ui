import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCcw, X } from "lucide-react";
import { useRef, useState } from "react";
import { api, type WorkloadInfo } from "../api";
import { ErrorMessage } from "./common";

const field = "mt-1.5 block w-full rounded-md border border-slate-700 bg-inset px-3 py-2 text-sm font-normal text-slate-100";

function ModelPicker({ provider }: { provider: string }) {
  const [manual, setManual] = useState(false);
  const [value, setValue] = useState("");
  const catalog = useQuery({
    queryKey: ["provider-models", provider],
    queryFn: () => api.providerModels(provider),
    retry: false,
    refetchOnWindowFocus: false
  });
  const models = catalog.data ?? [];
  const custom = manual || (!catalog.isLoading && !models.length);

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="agent-model">{custom ? "Model ID" : "Model"}</label>
        <div className="flex items-center gap-3 text-xs text-emerald-400">
          {(models.length > 0 || !custom) && (
            <button type="button" className="hover:underline" onClick={() => {
              setManual(!custom);
              setValue("");
            }}>{custom ? "Choose from list" : "Enter ID"}</button>
          )}
          <button type="button" aria-label="Refresh models" title="Refresh models"
            disabled={catalog.isFetching} onClick={() => catalog.refetch()}>
            <RefreshCcw size={14} className={catalog.isFetching ? "animate-spin" : ""} />
          </button>
        </div>
      </div>
      {custom ? (
        <input id="agent-model" className={field} name="model" required pattern=".*\S.*"
          value={value} onChange={(e) => { setManual(true); setValue(e.target.value); }}
          maxLength={200} placeholder="Exact model ID on your server" />
      ) : (
        <select id="agent-model" className={field} name="model" required
          value={models.includes(value) ? value : ""} onChange={(e) => setValue(e.target.value)}>
          <option value="">{catalog.isLoading ? "Loading models…" : "Choose a model"}</option>
          {models.map((model) => <option key={model} value={model}>{model}</option>)}
        </select>
      )}
      <p role="status" className="mt-1 text-xs text-slate-400">
        {catalog.isError ? "Could not refresh models. Check the server or enter an ID."
          : !catalog.isLoading && !models.length ? "No models listed. Check the provider or enter an ID." : ""}
      </p>
    </div>
  );
}

export function NewModelAgent({ onCreated }: { onCreated: (name: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const cache = useQueryClient();
  const providers = useQuery({
    queryKey: ["model-providers"], queryFn: api.modelProviders, enabled: open, retry: false
  });
  const servers = useQuery({
    queryKey: ["mcp-servers"], queryFn: api.mcpServers, enabled: open, retry: false,
    refetchOnWindowFocus: false
  });
  const [server, setServer] = useState("");
  const [tools, setTools] = useState<string[]>([]);
  const [choice, setChoice] = useState("");
  const provider = providers.data?.includes(choice) ? choice : providers.data?.[0] ?? "";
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
        onClick={() => { create.reset(); setChoice(""); setServer(""); setTools([]); setOpen(true); dialog.current?.showModal(); }}>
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
          if (server && !tools.length) return;
          create.mutate({
            name: read("name"), provider: read("provider"), model: read("model"),
            instructions: read("instructions"), mcp_enabled: !server && fields.has("mcp"),
            ...(server ? { mcp_server: server, mcp_tools: tools } : {})
          });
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
              <select name="provider" className={field} required value={provider} onChange={(event) => setChoice(event.target.value)}>
                {providers.data.map((id) => <option key={id} value={id}>{id === "ollama" ? "Ollama" : "OpenAI compatible"}</option>)}
              </select>
            </label>
            <ModelPicker key={provider} provider={provider} />
            <label className="block">Instructions <span className="text-slate-400">(optional)</span>
              <textarea name="instructions" className={field} rows={4} maxLength={8000} placeholder="Summarize changes for release notes. Flag breaking changes first." />
            </label>
            {servers.isError && <p role="status" className="text-xs text-slate-400">External MCP servers unavailable.</p>}
            {servers.data && Object.keys(servers.data).length > 0 && (
              <label className="block">Tool source
                <select className={field} value={server} onChange={(event) => {
                  setServer(event.target.value);
                  setTools([]);
                }}>
                  <option value="">Local options</option>
                  {Object.keys(servers.data).map((id) => <option key={id} value={id}>MCP · {id}</option>)}
                </select>
              </label>
            )}
            {server ? (
              <fieldset className="space-y-2 rounded-md border border-slate-700 px-3 py-2.5">
                <legend className="px-1 text-xs text-slate-300">Allow at least one tool</legend>
                {(servers.data?.[server] ?? []).map((name) => (
                  <label key={name} className="flex items-center gap-2">
                    <input type="checkbox" className="accent-emerald-400" checked={tools.includes(name)}
                      onChange={(event) => setTools(event.target.checked ? [...tools, name] : tools.filter((t) => t !== name))} />
                    <code>{name}</code>
                  </label>
                ))}
                <p className="text-xs text-slate-400">The server receives tool arguments. Results go to the model provider.</p>
              </fieldset>
            ) : (
              <label className="flex items-start gap-2.5 rounded-md border border-slate-700 px-3 py-2.5">
                <input type="checkbox" name="mcp" className="mt-1 accent-emerald-400" />
                <span>
                  <span className="block font-medium">Use built-in MCP tools</span>
                  <span className="mt-1 block text-xs text-slate-400">
                    Arithmetic, days between dates and UTC time. Requires a model that supports tool calls.
                  </span>
                </span>
              </label>
            )}
            <p className="text-xs text-slate-400">The provider receives these instructions and up to 12 prior messages from this session. Keep credentials out of instructions.</p>
            {create.error && <ErrorMessage error={create.error} fallback="Unable to create the agent." />}
            <footer className="flex justify-end gap-3">
              <button type="button" disabled={create.isPending} onClick={() => dialog.current?.close()}>Cancel</button>
              <button type="submit" disabled={create.isPending || (!!server && !tools.length)} className="rounded-md bg-emerald-400 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50">{create.isPending ? "Creating…" : "Create agent"}</button>
            </footer>
          </>}
        </form>}
      </dialog>
    </>
  );
}
