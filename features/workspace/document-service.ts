import { z } from "zod";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";
import { isLocalWorkspaceId } from "./workspace-service";
import { recordLocalActivity } from "./activity-service";

export const MAX_WORKSPACE_FILE_BYTES = 25 * 1024 * 1024;
export const ALLOWED_WORKSPACE_FILE_TYPES = new Set([
  "application/pdf", "image/png", "image/jpeg", "image/webp", "image/svg+xml",
  "text/plain", "text/csv", "text/markdown", "application/json", "application/zip",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

const EXTENSION_MIME_FALLBACK: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
  txt: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  csv: "text/csv",
  json: "application/json",
  zip: "application/zip",
};

export function resolveWorkspaceMimeType(file: Pick<File, "type" | "name">): string {
  const raw = (file.type || "").trim().toLowerCase();
  if (raw) return raw;
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  return EXTENSION_MIME_FALLBACK[ext] || "";
}

export type WorkspaceDocument = {
  id: string;
  workspaceId: string;
  title: string;
  fileName: string;
  mimeType: string;
  size: number;
  storagePath: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
};

const DocumentMetadataSchema = z.object({
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  size: z.number().int().nonnegative(),
});

const LOCAL_DOCUMENTS_KEY = "crewvilla-demo-documents";
const LOCAL_DOCUMENT_BLOBS_KEY = "crewvilla-demo-document-blobs";
const sessionBlobUrls = new Map<string, string>();

function readLocalFileDataUrl(file: File): Promise<string | null> {
  if (file.size > 1_500_000 || typeof FileReader === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function readLocalBlobMap(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(LOCAL_DOCUMENT_BLOBS_KEY) || "{}") as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeLocalBlob(docId: string, dataUrl: string): void {
  if (typeof window === "undefined") return;
  try {
    const current = readLocalBlobMap();
    current[docId] = dataUrl;
    window.localStorage.setItem(LOCAL_DOCUMENT_BLOBS_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

function removeLocalBlob(docId: string): void {
  sessionBlobUrls.delete(docId);
  if (typeof window === "undefined") return;
  try {
    const current = readLocalBlobMap();
    if (docId in current) {
      delete current[docId];
      window.localStorage.setItem(LOCAL_DOCUMENT_BLOBS_KEY, JSON.stringify(current));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function isLocalDocWorkspace(workspaceId: string): boolean {
  return !hasSupabaseConfig || isLocalWorkspaceId(workspaceId);
}

function localDocuments(): WorkspaceDocument[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(LOCAL_DOCUMENTS_KEY) || "[]") as unknown;
    return Array.isArray(parsed) ? (parsed as WorkspaceDocument[]) : [];
  } catch {
    return [];
  }
}

function writeLocalDocuments(docs: WorkspaceDocument[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_DOCUMENTS_KEY, JSON.stringify(docs));
  } catch {
    // Ignore storage quota errors
  }
}

export function validateWorkspaceFile(file: Pick<File, "size" | "type" | "name">): string {
  if (file.size > MAX_WORKSPACE_FILE_BYTES) throw new Error("Files must be 25 MB or smaller");
  const mimeType = resolveWorkspaceMimeType(file);
  if (!ALLOWED_WORKSPACE_FILE_TYPES.has(mimeType)) throw new Error(`Unsupported file type for ${file.name}`);
  return mimeType;
}

export async function fetchWorkspaceDocuments(workspaceId: string): Promise<WorkspaceDocument[]> {
  if (isLocalDocWorkspace(workspaceId)) {
    return localDocuments().filter((item) => item.workspaceId === workspaceId);
  }
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase
    .from("shared_documents")
    .select("id, workspace_id, title, content, storage_path, created_by, created_at, profiles:created_by(display_name)")
    .eq("workspace_id", workspaceId)
    .eq("kind", "file")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []).flatMap((row) => {
    const parsed = DocumentMetadataSchema.safeParse(row.content);
    if (!parsed.success) return [];
    const creator = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return [{ id: row.id, workspaceId: row.workspace_id, title: row.title, ...parsed.data, storagePath: row.storage_path, createdBy: row.created_by, createdByName: creator?.display_name || "Teammate", createdAt: row.created_at }];
  });
}

export async function uploadWorkspaceDocument(workspaceId: string, file: File): Promise<void> {
  const mimeType = validateWorkspaceFile(file);
  if (isLocalDocWorkspace(workspaceId)) {
    const id = crypto.randomUUID();
    const authorName =
      (typeof window !== "undefined" && window.localStorage.getItem("crewvilla-display-name")) || "You";
    const dataUrl = await readLocalFileDataUrl(file);
    if (dataUrl) {
      writeLocalBlob(id, dataUrl);
    } else if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      sessionBlobUrls.set(id, URL.createObjectURL(file));
    }
    const next: WorkspaceDocument = {
      id,
      workspaceId,
      title: file.name,
      fileName: file.name,
      mimeType,
      size: file.size,
      storagePath: null,
      createdBy: "local-user",
      createdByName: authorName,
      createdAt: new Date().toISOString(),
    };
    writeLocalDocuments([next, ...localDocuments()]);
    recordLocalActivity({ workspaceId, verb: "insert", objectType: "shared_documents", objectId: id, name: file.name });
    return;
  }
  const supabase = createSupabaseBrowserClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Authentication required");
  const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "file";
  const storagePath = `${workspaceId}/${user.id}/${crypto.randomUUID()}-${safeName}`;
  const { error: uploadError } = await supabase.storage.from("workspace-files").upload(storagePath, file, { contentType: mimeType, upsert: false });
  if (uploadError) throw new Error(uploadError.message);
  const { error: recordError } = await supabase.from("shared_documents").insert({ workspace_id: workspaceId, title: file.name, kind: "file", content: { fileName: file.name, mimeType, size: file.size }, storage_path: storagePath, created_by: user.id });
  if (recordError) {
    await supabase.storage.from("workspace-files").remove([storagePath]);
    throw new Error(recordError.message);
  }
}

export async function getWorkspaceDocumentUrl(document: WorkspaceDocument): Promise<string | null> {
  if (isLocalDocWorkspace(document.workspaceId)) {
    return sessionBlobUrls.get(document.id) || readLocalBlobMap()[document.id] || null;
  }
  if (!document.storagePath) return null;
  const { data, error } = await createSupabaseBrowserClient().storage.from("workspace-files").createSignedUrl(document.storagePath, 60);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export async function deleteWorkspaceDocument(document: WorkspaceDocument): Promise<void> {
  if (isLocalDocWorkspace(document.workspaceId)) {
    removeLocalBlob(document.id);
    writeLocalDocuments(localDocuments().filter((item) => item.id !== document.id));
    recordLocalActivity({ workspaceId: document.workspaceId, verb: "delete", objectType: "shared_documents", objectId: document.id, name: document.fileName });
    return;
  }
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.from("shared_documents").delete().eq("id", document.id).eq("workspace_id", document.workspaceId);
  if (error) throw new Error(error.message);
  if (document.storagePath) await supabase.storage.from("workspace-files").remove([document.storagePath]);
}
