"use client";

import { Download, Eye, FileImage, FileSpreadsheet, FileText, Loader2, RefreshCw, Search, Trash2, UploadCloud } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { deleteWorkspaceDocument, fetchWorkspaceDocuments, getWorkspaceDocumentUrl, uploadWorkspaceDocument, type WorkspaceDocument } from "./document-service";

type FileCategory = "all" | "images" | "docs" | "data";

function classifyDocument(doc: WorkspaceDocument): Exclude<FileCategory, "all"> {
  const mime = (doc.mimeType || "").toLowerCase();
  const ext = doc.fileName.split(".").pop()?.toLowerCase() || "";
  if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext)) return "images";
  if (["csv", "xlsx", "xls", "json", "ts", "tsx", "js", "py", "sql", "yaml", "yml"].includes(ext) || mime.includes("json") || mime.includes("csv")) return "data";
  return "docs";
}

function DocumentIcon({ category }: { category: Exclude<FileCategory, "all"> }) {
  if (category === "images") return <FileImage size={20} />;
  if (category === "data") return <FileSpreadsheet size={20} />;
  return <FileText size={20} />;
}

function readableBytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function DocumentsView({ workspaceId }: { workspaceId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<WorkspaceDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<FileCategory>("all");
  const [deletingDoc, setDeletingDoc] = useState<WorkspaceDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [preview, setPreview] = useState<{ document: WorkspaceDocument; url: string; textContent?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try { setDocuments(await fetchWorkspaceDocuments(workspaceId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load files"); }
    finally { setLoading(false); }
  }, [workspaceId]);

  useEffect(() => { void reload(); }, [reload]);

  const upload = async (filesInput?: FileList | File | null) => {
    const fileList = filesInput instanceof File ? [filesInput] : filesInput ? Array.from(filesInput) : [];
    if (fileList.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of fileList) {
        await uploadWorkspaceDocument(workspaceId, file);
      }
      await reload();
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Upload failed"); }
    finally { setUploading(false); if (input.current) input.current.value = ""; }
  };

  const open = async (document: WorkspaceDocument) => {
    try {
      const url = await getWorkspaceDocumentUrl(document);
      if (url) {
        if (url.startsWith("data:") || url.startsWith("blob:")) {
          const link = window.document.createElement("a");
          link.href = url;
          link.download = document.fileName;
          link.click();
        } else {
          window.open(url, "_blank", "noopener,noreferrer");
        }
      } else {
        setError("File content unavailable for this older local entry. Upload again to store locally.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Download failed");
    }
  };

  const openPreview = async (document: WorkspaceDocument) => {
    setError(null);
    try {
      const url = await getWorkspaceDocumentUrl(document);
      if (!url) {
        setError("File content unavailable for this older local entry. Upload again to store locally.");
        return;
      }
      const isText = document.mimeType.startsWith("text/") || /\.(json|md|csv|txt|ts|tsx|js|yml|yaml|svg)$/i.test(document.fileName);
      let textContent: string | undefined;
      if (isText) {
        try {
          const res = await fetch(url);
          if (res.ok) textContent = (await res.text()).slice(0, 40_000);
        } catch {
          // Fallback to download/link view
        }
      }
      setPreview({ document, url, textContent });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not preview file");
    }
  };

  const confirmRemove = async () => {
    if (!deletingDoc || deleting) return;
    setDeleting(true);
    try {
      await deleteWorkspaceDocument(deletingDoc);
      setDeletingDoc(null);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  const totalBytes = documents.reduce((sum, d) => sum + (d.size || 0), 0);
  const filteredDocs = documents.filter((d) => {
    if (category !== "all" && classifyDocument(d) !== category) return false;
    return !query.trim() || d.fileName.toLowerCase().includes(query.toLowerCase()) || d.createdByName.toLowerCase().includes(query.toLowerCase());
  });

  return (
    <div
      className="mx-auto max-w-6xl space-y-6 p-4 md:p-7"
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files?.length) void upload(e.dataTransfer.files);
      }}
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-bold tracking-[.18em] text-[#4b7a5e]">PRIVATE FILES</div>
          <h2 className="mt-2 text-3xl font-bold tracking-tight">Workspace library</h2>
          <p className="mt-1 text-sm text-[#68736b]">Secure files shared only with members of this workspace.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {documents.length > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-black/10 bg-white px-3 py-1.5">
              <Search size={14} className="text-[#68736b]" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search files" placeholder="Search files…" className="w-36 bg-transparent text-xs outline-none" />
            </div>
          )}
          <Button variant="outline" size="sm" onClick={() => void reload()} disabled={loading}><RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh</Button>
          <input ref={input} type="file" multiple className="hidden" onChange={(event) => void upload(event.target.files)} />
          <Button onClick={() => input.current?.click()} disabled={uploading}>{uploading ? <Loader2 className="animate-spin" size={17} /> : <UploadCloud size={17} />} Upload file</Button>
        </div>
      </div>

      <div className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-4 text-xs leading-5 transition ${dragging ? "border-[#173f2b] bg-[#d8f3dc] text-[#173f2b] font-semibold" : "border-[#c9ddbc] bg-[#eef6e6] text-[#315e45]"}`}>
        <span>{dragging ? "Drop file anywhere here to upload securely to this workspace…" : "Files are private, limited to 25 MB, and delivered through one-minute signed URLs. Drag & drop or click Upload file."}</span>
        {documents.length > 0 && (
          <span className="font-bold text-[#173f2b]">
            {documents.length} file{documents.length === 1 ? "" : "s"} · {readableBytes(totalBytes)} total
          </span>
        )}
      </div>

      {documents.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: "All files" },
              { id: "images", label: "Images" },
              { id: "docs", label: "Docs & PDF" },
              { id: "data", label: "Code & Data" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={category === tab.id}
              onClick={() => setCategory(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                category === tab.id ? "bg-[#173f2b] text-[#c8f560]" : "bg-white border border-black/10 text-[#68736b] hover:bg-black/5"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}

      {loading ? (
        <div className="flex justify-center p-16 text-[#68736b]"><Loader2 className="animate-spin" /></div>
      ) : documents.length === 0 ? (
        <button type="button" onClick={() => input.current?.click()} className="w-full rounded-[24px] border-2 border-dashed border-black/10 bg-white/45 p-14 text-center hover:border-[#4b7a5e] transition">
          <UploadCloud className="mx-auto text-black/25" size={36} />
          <h3 className="mt-3 font-bold">Upload the first workspace file</h3>
          <p className="mt-1 text-sm text-[#68736b]">Product briefs, research, decks, and supporting assets belong here.</p>
        </button>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredDocs.map((document) => {
            const docCategory = classifyDocument(document);
            return (
              <article key={document.id} className="flex items-center gap-3 rounded-2xl border border-black/[.07] bg-[#fffdf7] p-4 shadow-xs transition hover:shadow-sm">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#173f2b] text-[#c8f560]">
                  <DocumentIcon category={docCategory} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-bold">{document.fileName}</h3>
                  <p className="mt-1 text-xs text-[#68736b]">{readableBytes(document.size)} · {document.createdByName} · {new Date(document.createdAt).toLocaleDateString()}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => void openPreview(document)} aria-label={`Preview ${document.fileName}`} title="Preview"><Eye size={16} /></Button>
                <Button variant="ghost" size="icon" onClick={() => void open(document)} aria-label={`Download ${document.fileName}`} title="Download"><Download size={16} /></Button>
                <Button variant="ghost" size="icon" onClick={() => setDeletingDoc(document)} aria-label={`Delete ${document.fileName}`} className="text-red-600"><Trash2 size={16} /></Button>
              </article>
            );
          })}
          {filteredDocs.length === 0 && (
            <div className="col-span-full rounded-2xl border border-dashed border-black/15 p-8 text-center text-sm text-[#68736b]">
              {query.trim() ? <>No files match &ldquo;{query.trim()}&rdquo;.</> : "No files in this category yet."}
            </div>
          )}
        </div>
      )}

      {preview && (
        <Dialog open title={preview.document.fileName} onClose={() => setPreview(null)}>
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-[#68736b]">
              <span>{readableBytes(preview.document.size)} · {preview.document.mimeType}</span>
              <Button size="sm" variant="outline" onClick={() => void open(preview.document)}>
                <Download size={14} /> Download
              </Button>
            </div>
            {preview.document.mimeType.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview.url} alt={preview.document.fileName} className="max-h-[420px] w-full rounded-xl border border-black/10 bg-[#faf7f0] object-contain" />
            ) : preview.textContent !== undefined ? (
              <pre className="max-h-[400px] overflow-auto rounded-xl border border-black/10 bg-[#faf7f0] p-4 font-mono text-xs leading-relaxed text-[#17211b]">{preview.textContent}</pre>
            ) : (
              <div className="rounded-xl border border-dashed border-black/15 bg-[#faf7f0] p-8 text-center text-sm text-[#68736b]">
                Inline preview is available for images and text files. Click Download to open this file locally.
              </div>
            )}
          </div>
        </Dialog>
      )}

      {deletingDoc && (
        <Dialog open title="Delete file?" onClose={() => !deleting && setDeletingDoc(null)}>
          <p className="text-sm text-[#68736b]">Remove <strong className="text-[#17211b]">{deletingDoc.fileName}</strong> from the workspace library?</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" disabled={deleting} onClick={() => setDeletingDoc(null)}>Cancel</Button>
            <Button disabled={deleting} className="bg-[#b64b3e] text-white hover:bg-[#9f3f34]" onClick={() => void confirmRemove()}>
              {deleting ? <Loader2 className="animate-spin" size={15} /> : "Delete"}
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
