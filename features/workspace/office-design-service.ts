import { z } from "zod";
import type { OfficeTemplateId } from "@/features/auth/company-intake";
import { normalizeOfficeTemplate } from "@/features/virtual-office/office-templates";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";
import { DEFAULT_OFFICE_DESIGN, type OfficeDesignSettings } from "@/features/virtual-office/office-design";
import { isUuid } from "./workspace-service";

const DesignSchema = z.object({
  theme: z.enum(["atelier", "biophilic", "midnight"]),
  accentColor: z.string().regex(/^#[0-9a-f]{6}$/i),
  terraceEnabled: z.boolean(),
  plantsEnabled: z.boolean(),
});

const localKey = (workspaceId: string) => `crewvilla-office-design:${workspaceId}`;
const localTemplateKey = (workspaceId: string) => `crewvilla-office-template:${workspaceId}`;

export async function loadOfficeTemplate(workspaceId: string): Promise<OfficeTemplateId> {
  if (!hasSupabaseConfig || !isUuid(workspaceId)) {
    if (typeof window === "undefined") return "remote-hq";
    try {
      return normalizeOfficeTemplate(
        window.localStorage.getItem(localTemplateKey(workspaceId)) ||
          window.localStorage.getItem("crewvilla-office-template"),
      );
    } catch {
      return "remote-hq";
    }
  }
  const { data, error } = await createSupabaseBrowserClient()
    .from("office_layouts")
    .select("template_key")
    .eq("workspace_id", workspaceId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return "remote-hq";
  return normalizeOfficeTemplate(data?.template_key);
}

export async function loadOfficeDesign(workspaceId: string): Promise<OfficeDesignSettings> {
  if (!hasSupabaseConfig || !isUuid(workspaceId)) {
    if (typeof window === "undefined") return DEFAULT_OFFICE_DESIGN;
    try { return DesignSchema.parse(JSON.parse(window.localStorage.getItem(localKey(workspaceId)) || "null")); }
    catch { return DEFAULT_OFFICE_DESIGN; }
  }
  const { data, error } = await createSupabaseBrowserClient().from("office_layouts").select("layout").eq("workspace_id", workspaceId).order("version", { ascending: false }).limit(1).maybeSingle();
  if (error) {
    if (error.message.includes("invalid input syntax for type uuid")) return DEFAULT_OFFICE_DESIGN;
    throw new Error(error.message);
  }
  const layout = (data?.layout || {}) as Record<string, unknown>;
  const parsed = DesignSchema.safeParse(layout.design);
  return parsed.success ? parsed.data : DEFAULT_OFFICE_DESIGN;
}

export async function saveOfficeDesign(workspaceId: string, design: OfficeDesignSettings): Promise<void> {
  const validated = DesignSchema.parse(design);
  if (!hasSupabaseConfig || !isUuid(workspaceId)) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(localKey(workspaceId), JSON.stringify(validated));
    } catch {
      // Ignore storage quota errors
    }
    return;
  }
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase
    .from("office_layouts")
    .select("id, layout, version")
    .eq("workspace_id", workspaceId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) {
    const { error: insertError } = await supabase.from("office_layouts").insert({
      workspace_id: workspaceId,
      name: "CrewVilla HQ",
      template_key: "remote-hq",
      version: 1,
      layout: { spawn: { x: 0, z: 1.6 }, design: validated },
    });
    if (insertError) throw new Error(insertError.message);
    return;
  }
  const layout = (data.layout || {}) as Record<string, unknown>;
  const { data: updated, error: updateError } = await supabase
    .from("office_layouts")
    .update({ layout: { ...layout, design: validated }, version: data.version + 1, updated_at: new Date().toISOString() })
    .eq("id", data.id)
    .select("id")
    .maybeSingle();
  if (updateError) throw new Error(updateError.message);
  if (!updated) throw new Error("Only workspace owners and admins can update the office design");
}
