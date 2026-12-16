import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, X } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "../api";
import { ErrorMessage } from "./common";

export function DocumentDialog({ agent, session, tools }: { agent: string; session: string; tools: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<File>();
  const cache = useQueryClient();
  const queryKey = ["document", agent, session];
  const query = useQuery({ queryKey, queryFn: () => api.document(agent, session), retry: false });
  const doc = query.data;
  const change = useMutation({
    mutationFn: async (upload: File | null) => {
      if (!upload) return api.document(agent, session, { method: "DELETE" });
      if (upload.size > 128000 || !/\.(md|txt)$/.test(upload.name)) {
        throw new Error("Choose a .txt or .md file with up to 32,000 characters.");
      }
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await upload.arrayBuffer());
      if (!text.trim() || Array.from(text).length > 32000) throw new Error("Use 1 to 32,000 characters.");
      return api.document(agent, session, { method: "PUT", body: JSON.stringify({ name: upload.name, text }) });
    },
    onSuccess: async result => {
      await cache.cancelQueries({ queryKey });
      cache.setQueryData(queryKey, result);
      dialog.current?.close();
    }
  });
  if (tools && !doc) return null;
  return <>
    <button className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-emerald-300"
      onClick={() => { change.reset(); setFile(undefined); dialog.current?.showModal(); }}>
      <FileText size={15} className={doc ? "text-emerald-400" : ""} />
      {doc ? "1 document" : "Document"}
    </button>
    <dialog ref={dialog} aria-labelledby="document-title" onClose={() => dialog.current?.querySelector("form")?.reset()}
      className="m-auto w-[min(460px,92vw)] rounded-xl border border-slate-700 bg-panel text-slate-100 backdrop:bg-black/60">
      <header className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 id="document-title" className="font-semibold">Session document</h2>
        <button aria-label="Close document" onClick={() => dialog.current?.close()}><X size={18}/></button>
      </header>
      <form className="space-y-4 p-5 text-sm" onSubmit={event => {
        event.preventDefault();
        if (file) change.mutate(file);
      }}>
        {query.isLoading && <p>Loading document…</p>}
        {query.error && <ErrorMessage error={query.error} fallback="Cannot load document." />}
        {doc && <div className="break-all rounded-lg bg-inset p-3">
          {doc.name}
          <p className="mt-1 text-xs text-slate-400">{doc.sections} {doc.sections === 1 ? "section" : "sections"} · {doc.mode === "semantic" ? "Semantic" : "Keyword"} search</p>
        </div>}
        <p className="text-slate-300">Matching excerpts go to the model on each turn, including scheduled messages. Removing the file keeps past messages and run data.</p>
        {!tools && <label className="block text-xs text-slate-400">UTF-8 text or Markdown · up to 32,000 characters
          <input type="file" accept=".txt,.md" aria-label="Choose document" onChange={event => setFile(event.target.files?.[0])}
            className="mt-2 block w-full rounded-md border border-slate-700 p-3 file:mr-3 file:rounded file:border-0 file:bg-slate-700 file:px-3 file:py-2 file:text-white" />
        </label>}
        {change.error && <ErrorMessage error={change.error} fallback="Document update failed." />}
        <footer className="flex items-center justify-end gap-3">
          {doc && <button type="button" className="mr-auto text-red-300" disabled={change.isPending}
            onClick={() => { if (window.confirm("Remove this document from future messages?")) change.mutate(null); }}>Remove</button>}
          {!tools && <button disabled={!file || change.isPending || !query.isSuccess}
            className="rounded-md bg-emerald-400 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50">
            {change.isPending ? "Saving…" : doc ? "Replace document" : "Attach document"}
          </button>}
        </footer>
      </form>
    </dialog>
  </>;
}
