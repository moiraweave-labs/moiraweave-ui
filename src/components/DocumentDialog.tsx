import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, X } from "lucide-react";
import { useRef, useState } from "react";
import { readDocuments } from "../readDocuments";
import { api } from "../api";
import { ErrorMessage } from "./common";

export function DocumentDialog({ agent, session, tools }: { agent: string; session: string; tools: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const cache = useQueryClient();
  const queryKey = ["document", agent, session];
  const query = useQuery({ queryKey, queryFn: () => api.document(agent, session), retry: false });
  const doc = query.data;
  const change = useMutation({
    mutationFn: async (upload: File[] | null) => {
      if (!upload) return api.document(agent, session, { method: "DELETE" });
      const body = await readDocuments(upload);
      return api.document(agent, session, { method: "PUT", body: JSON.stringify(body) });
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
      onClick={() => { change.reset(); setFiles([]); dialog.current?.showModal(); }}>
      <FileText size={15} className={doc ? "text-emerald-400" : ""} />
      {doc?.files ? doc.name : doc ? "1 document" : "Document"}
    </button>
    <dialog ref={dialog} aria-labelledby="document-title" onClose={() => dialog.current?.querySelector("form")?.reset()}
      className="m-auto w-[min(460px,92vw)] rounded-xl border border-slate-700 bg-panel text-slate-100 backdrop:bg-black/60">
      <header className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 id="document-title" className="font-semibold">Session document</h2>
        <button aria-label="Close document" onClick={() => dialog.current?.close()}><X size={18}/></button>
      </header>
      <form className="space-y-4 p-5 text-sm" onSubmit={event => {
        event.preventDefault();
        if (files.length) change.mutate(files);
      }}>
        {query.isLoading && <p>Loading document…</p>}
        {query.error && <ErrorMessage error={query.error} fallback="Cannot load document." />}
        {doc && <div className="break-all rounded-lg bg-inset p-3">
          {(doc.files || [doc.name]).map(name => <p key={name}>{name}</p>)}
          <p className="mt-1 text-xs text-slate-400">{doc.sections} {doc.sections === 1 ? "section" : "sections"} · {doc.mode === "semantic" ? "Semantic" : "Keyword"} search</p>
        </div>}
        <p className="text-slate-300">Matching excerpts go to the model on each turn, including scheduled messages. Replacing or removing files keeps past messages and run data.</p>
        {!tools && <label className="block text-xs text-slate-400">Up to 8 PDF, Markdown or text files · 32,000 characters total
          <input type="file" multiple accept=".txt,.md,.pdf" disabled={change.isPending} aria-label="Choose document" onChange={event => setFiles(Array.from(event.target.files || []))}
            className="mt-2 block w-full rounded-md border border-slate-700 p-3 file:mr-3 file:rounded file:border-0 file:bg-slate-700 file:px-3 file:py-2 file:text-white" />
          <span className="mt-2 block">PDF text is extracted in this browser. Use selectable text, up to 10 MB and 100 pages per PDF.</span>
        </label>}
        {files.length > 1 && <ul className="max-h-28 overflow-auto break-all text-xs">{files.map((f,i) => <li key={i}>{f.name}</li>)}</ul>}
        {change.error && <ErrorMessage error={change.error} fallback="Document update failed." />}
        <footer className="flex items-center justify-end gap-3">
          {doc && <button type="button" className="mr-auto text-red-300" disabled={change.isPending}
            onClick={() => { if (window.confirm("Remove all attached files from future messages?")) change.mutate(null); }}>Remove</button>}
          {!tools && <button disabled={!files.length || change.isPending || !query.isSuccess}
            className="rounded-md bg-emerald-400 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50">
            {change.isPending ? "Saving…" : doc?.files || (doc && files.length > 1) ? "Replace all files" : doc ? "Replace document" : files.length > 1 ? "Attach files" : "Attach document"}
          </button>}
        </footer>
      </form>
    </dialog>
  </>;
}
