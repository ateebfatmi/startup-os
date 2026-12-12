import { z } from "zod";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";
import { OFFICE_ASSET_KEYS, OFFICE_OBJECT_CATALOG, sanitizeEmbedUrl, type OfficeObject } from "@/features/virtual-office/office-object-catalog";
import { isUuid } from "./workspace-service";

const TransformSchema = z.object({
  x: z.number().min(-20).max(20),
  y: z.number().min(0).max(6).default(0),
  z: z.number().min(-16).max(16),
  rotationY: z.number().min(-Math.PI * 2).max(Math.PI * 2).default(0),
  scale: z.number().min(0.5).max(2).default(1),
});
const AssetSchema = z.enum(OFFICE_ASSET_KEYS as [typeof OFFICE_ASSET_KEYS[number], ...typeof OFFICE_ASSET_KEYS]);
const StoredObjectSchema = z.object({
  id: z.string(),
  assetKey: AssetSchema,
  transform: TransformSchema,
  interaction: z.object({ embedUrl: z.string().optional() }).nullable().optional(),
});
const localKey = (workspaceId: string) => `crewvilla-office-objects:${workspaceId}`;

function buildInteraction(assetKey: OfficeObject["assetKey"], rawInteraction: unknown): OfficeObject["interaction"] {
  const base = OFFICE_OBJECT_CATALOG[assetKey].interaction || null;
  if (!base) return null;
  const candidateUrl = rawInteraction && typeof rawInteraction === "object"
    ? (rawInteraction as { embedUrl?: unknown }).embedUrl
    : undefined;
  const cleanUrl = typeof candidateUrl === "string" ? sanitizeEmbedUrl(candidateUrl) : null;
  return cleanUrl ? { ...base, embedUrl: cleanUrl } : base;
}

function localObjects(workspaceId: string): OfficeObject[] {
  try {
    return z.array(StoredObjectSchema)
      .parse(JSON.parse(window.localStorage.getItem(localKey(workspaceId)) || "[]"))
      .map((object) => ({
        id: object.id,
        assetKey: object.assetKey,
        transform: object.transform,
        interaction: buildInteraction(object.assetKey, object.interaction),
      }));
  } catch {
    return [];
  }
}

async function findLatestLayoutId(workspaceId: string): Promise<string | null> {
  const { data, error } = await createSupabaseBrowserClient()
    .from("office_layouts")
    .select("id")
    .eq("workspace_id", workspaceId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.id ?? null;
}

async function ensureLayoutId(workspaceId: string): Promise<string> {
  const existingId = await findLatestLayoutId(workspaceId);
  if (existingId) return existingId;
  const { data, error } = await createSupabaseBrowserClient()
    .from("office_layouts")
    .insert({
      workspace_id: workspaceId,
      name: "CrewVilla HQ",
      template_key: "remote-hq",
      version: 1,
      layout: { spawn: { x: 0, z: 1.6 } },
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

async function canUseSupabase(workspaceId: string): Promise<boolean> {
  if (!hasSupabaseConfig || !isUuid(workspaceId)) return false;
  try {
    const { data } = await createSupabaseBrowserClient().auth.getSession();
    return Boolean(data.session);
  } catch {
    return false;
  }
}

export async function loadOfficeObjects(workspaceId: string): Promise<OfficeObject[]> {
  if (!(await canUseSupabase(workspaceId))) return localObjects(workspaceId);
  try {
    const supabase = createSupabaseBrowserClient();
    const layoutId = await findLatestLayoutId(workspaceId);
    if (!layoutId) return localObjects(workspaceId);
    const { data, error } = await supabase.from("office_objects").select("id, asset_key, transform, interaction").eq("office_layout_id", layoutId).order("created_at");
    if (error) throw new Error(error.message);
    return (data || []).flatMap((row) => {
      const asset = AssetSchema.safeParse(row.asset_key); const transform = TransformSchema.safeParse(row.transform);
      if (!asset.success || !transform.success) return [];
      return [{ id: row.id, assetKey: asset.data, transform: transform.data, interaction: buildInteraction(asset.data, row.interaction) }];
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes("invalid input syntax for type uuid") || err.message.includes("JSON object requested, multiple (or no) rows returned"))) {
      return localObjects(workspaceId);
    }
    throw err;
  }
}

export async function createOfficeObject(workspaceId: string, assetKey: string, transform: z.input<typeof TransformSchema>): Promise<OfficeObject[]> {
  const asset = AssetSchema.parse(assetKey); const validated = TransformSchema.parse(transform);
  const current = await loadOfficeObjects(workspaceId);
  if (current.length >= 25) throw new Error("Office layouts support up to 25 custom objects");
  if (!(await canUseSupabase(workspaceId))) {
    const next = [...current, { id: crypto.randomUUID(), assetKey: asset, transform: validated, interaction: OFFICE_OBJECT_CATALOG[asset].interaction || null }];
    window.localStorage.setItem(localKey(workspaceId), JSON.stringify(next)); return next;
  }
  const layoutId = await ensureLayoutId(workspaceId);
  const { error } = await createSupabaseBrowserClient().from("office_objects").insert({ office_layout_id: layoutId, asset_key: asset, transform: validated, interaction: OFFICE_OBJECT_CATALOG[asset].interaction || null });
  if (error) throw new Error(error.message);
  return loadOfficeObjects(workspaceId);
}

export async function updateOfficeObjectTransform(workspaceId: string, objectId: string, transform: z.input<typeof TransformSchema>): Promise<OfficeObject[]> {
  const validated = TransformSchema.parse(transform);
  if (!(await canUseSupabase(workspaceId))) {
    const next = localObjects(workspaceId).map((object) => object.id === objectId ? { ...object, transform: validated } : object);
    window.localStorage.setItem(localKey(workspaceId), JSON.stringify(next));
    return next;
  }
  const layoutId = await ensureLayoutId(workspaceId);
  const { data, error } = await createSupabaseBrowserClient()
    .from("office_objects")
    .update({ transform: validated })
    .eq("id", objectId)
    .eq("office_layout_id", layoutId)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Only workspace owners and admins can modify office objects");
  return loadOfficeObjects(workspaceId);
}

export async function updateOfficeObjectEmbedUrl(workspaceId: string, objectId: string, rawUrl: string): Promise<OfficeObject[]> {
  const sanitized = sanitizeEmbedUrl(rawUrl);
  if (!sanitized) throw new Error("Enter a valid https:// URL to embed on this screen");
  const baseInteraction = OFFICE_OBJECT_CATALOG.custom_embed.interaction!;
  const nextInteraction = { ...baseInteraction, embedUrl: sanitized };
  if (!(await canUseSupabase(workspaceId))) {
    const next = localObjects(workspaceId).map((object) =>
      object.id === objectId ? { ...object, interaction: nextInteraction } : object
    );
    window.localStorage.setItem(localKey(workspaceId), JSON.stringify(next));
    return next;
  }
  const layoutId = await ensureLayoutId(workspaceId);
  const { data, error } = await createSupabaseBrowserClient()
    .from("office_objects")
    .update({ interaction: nextInteraction })
    .eq("id", objectId)
    .eq("office_layout_id", layoutId)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Only workspace owners and admins can update interactive screens");
  return loadOfficeObjects(workspaceId);
}

export async function deleteOfficeObject(workspaceId: string, objectId: string): Promise<OfficeObject[]> {
  if (!(await canUseSupabase(workspaceId))) {
    const next = localObjects(workspaceId).filter((object) => object.id !== objectId);
    window.localStorage.setItem(localKey(workspaceId), JSON.stringify(next)); return next;
  }
  const layoutId = await ensureLayoutId(workspaceId);
  const { data, error } = await createSupabaseBrowserClient()
    .from("office_objects")
    .delete()
    .eq("id", objectId)
    .eq("office_layout_id", layoutId)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Only workspace owners and admins can remove office objects");
  return loadOfficeObjects(workspaceId);
}
