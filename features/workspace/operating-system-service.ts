import { z } from "zod";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";
import { isLocalWorkspaceId } from "./workspace-service";
import { recordLocalActivity } from "./activity-service";

export type Meeting = { id: string; workspaceId: string; title: string; agenda: string; startsAt: string; endsAt: string; timezone: string; status: "scheduled" | "active" | "completed" | "cancelled"; createdBy: string };
export type KeyResult = { id: string; objectiveId: string; title: string; unit: "number" | "percent" | "currency" | "boolean"; startValue: number; currentValue: number; targetValue: number };
export type Objective = { id: string; workspaceId: string; title: string; description: string; status: "draft" | "active" | "completed" | "cancelled"; ownerId: string | null; startsAt: string; dueAt: string | null; createdBy: string; keyResults: KeyResult[] };
export type WorkspaceNotification = { id: string; title: string; body: string; kind: string; readAt: string | null; createdAt: string };

const MeetingInput = z.object({ workspaceId: z.string().min(1), title: z.string().trim().min(1).max(180), agenda: z.string().trim().max(5000).default(""), startsAt: z.string().datetime(), endsAt: z.string().datetime(), timezone: z.string().min(1).max(80) }).refine((value) => new Date(value.endsAt) > new Date(value.startsAt), { message: "Meeting end must be after its start" });
const ObjectiveInput = z.object({ workspaceId: z.string().min(1), title: z.string().trim().min(1).max(180), description: z.string().trim().max(3000).default(""), dueAt: z.string().nullable(), keyResultTitle: z.string().trim().min(1).max(220), targetValue: z.number().positive(), keyResultUnit: z.enum(["number", "percent", "currency", "boolean"]).optional().default("number") });
const KeyResultInput = z.object({ workspaceId: z.string().min(1), objectiveId: z.string().min(1), title: z.string().trim().min(1).max(220), targetValue: z.number().positive(), unit: z.enum(["number", "percent", "currency", "boolean"]).default("number") });

const meetingsKey = (workspaceId: string) => `crewvilla-meetings:${workspaceId}`;
const objectivesKey = (workspaceId: string) => `crewvilla-objectives:${workspaceId}`;
const readNotificationsKey = "crewvilla-read-notifications";
const isLocalOsWorkspace = (workspaceId: string) => !hasSupabaseConfig || isLocalWorkspaceId(workspaceId);
const readLocal = <T>(key: string, fallback: T): T => { if (typeof window === "undefined") return fallback; try { return JSON.parse(window.localStorage.getItem(key) || "") as T; } catch { return fallback; } };
const readLocalList = <T>(key: string, fallback: T[]): T[] => {
  const parsed = readLocal<unknown>(key, fallback);
  return Array.isArray(parsed) ? (parsed as T[]) : fallback;
};
const writeLocal = (key: string, value: unknown) => {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore storage errors */ }
};

const demoMeetings = (workspaceId: string): Meeting[] => [{ id: "meeting-weekly", workspaceId, title: "Weekly product pulse", agenda: "Review launch blockers and assign owners.", startsAt: new Date(Date.now() + 3_600_000).toISOString(), endsAt: new Date(Date.now() + 5_400_000).toISOString(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, status: "scheduled", createdBy: "demo-user-1" }];
const demoObjectives = (workspaceId: string): Objective[] => [{ id: "objective-launch", workspaceId, title: "Launch a lovable private beta", description: "Prove activation and weekly team engagement.", status: "active", ownerId: "demo-user-1", startsAt: new Date().toISOString().slice(0, 10), dueAt: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10), createdBy: "demo-user-1", keyResults: [{ id: "kr-teams", objectiveId: "objective-launch", title: "Activate 20 startup teams", unit: "number", startValue: 0, currentValue: 8, targetValue: 20 }] }];

export async function fetchMeetings(workspaceId: string): Promise<Meeting[]> {
  if (isLocalOsWorkspace(workspaceId)) return readLocalList(meetingsKey(workspaceId), demoMeetings(workspaceId));
  const { data, error } = await createSupabaseBrowserClient().from("meetings").select("id, workspace_id, title, agenda, starts_at, ends_at, timezone, status, created_by").eq("workspace_id", workspaceId).order("starts_at");
  if (error) throw new Error(error.message);
  return (data || []).map((row) => ({ id: row.id, workspaceId: row.workspace_id, title: row.title, agenda: row.agenda, startsAt: row.starts_at, endsAt: row.ends_at, timezone: row.timezone, status: row.status, createdBy: row.created_by }));
}

export async function createMeeting(input: z.input<typeof MeetingInput>): Promise<void> {
  const value = MeetingInput.parse(input);
  if (isLocalOsWorkspace(value.workspaceId)) { const current = readLocalList(meetingsKey(value.workspaceId), demoMeetings(value.workspaceId)); const id = crypto.randomUUID(); writeLocal(meetingsKey(value.workspaceId), [...current, { id, ...value, status: "scheduled", createdBy: "demo-user-1" }].sort((a, b) => a.startsAt.localeCompare(b.startsAt))); recordLocalActivity({ workspaceId: value.workspaceId, verb: "insert", objectType: "meetings", objectId: id, name: value.title }); return; }
  const supabase = createSupabaseBrowserClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) throw new Error("Authentication required");
  const { error } = await supabase.from("meetings").insert({ workspace_id: value.workspaceId, title: value.title, agenda: value.agenda, starts_at: value.startsAt, ends_at: value.endsAt, timezone: value.timezone, created_by: user.id });
  if (error) throw new Error(error.message);
}

export async function updateMeetingStatus(workspaceId: string, meetingId: string, status: Meeting["status"]): Promise<void> {
  if (isLocalOsWorkspace(workspaceId)) {
    const current = readLocalList(meetingsKey(workspaceId), demoMeetings(workspaceId)).map((meeting) =>
      meeting.id === meetingId ? { ...meeting, status } : meeting
    );
    writeLocal(meetingsKey(workspaceId), current);
    return;
  }
  const { error } = await createSupabaseBrowserClient()
    .from("meetings")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", meetingId)
    .eq("workspace_id", workspaceId);
  if (error) throw new Error(error.message);
}

export async function deleteMeeting(workspaceId: string, meetingId: string): Promise<void> {
  if (isLocalOsWorkspace(workspaceId)) {
    const current = readLocalList(meetingsKey(workspaceId), demoMeetings(workspaceId)).filter((meeting) => meeting.id !== meetingId);
    writeLocal(meetingsKey(workspaceId), current);
    return;
  }
  const { error } = await createSupabaseBrowserClient()
    .from("meetings")
    .delete()
    .eq("id", meetingId)
    .eq("workspace_id", workspaceId);
  if (error) throw new Error(error.message);
}

export async function fetchObjectives(workspaceId: string): Promise<Objective[]> {
  if (isLocalOsWorkspace(workspaceId)) return readLocalList(objectivesKey(workspaceId), demoObjectives(workspaceId));
  const { data, error } = await createSupabaseBrowserClient().from("objectives").select("id, workspace_id, title, description, status, owner_id, starts_at, due_at, created_by, key_results(id, objective_id, title, unit, start_value, current_value, target_value)").eq("workspace_id", workspaceId).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []).map((row) => ({ id: row.id, workspaceId: row.workspace_id, title: row.title, description: row.description, status: row.status, ownerId: row.owner_id, startsAt: row.starts_at, dueAt: row.due_at, createdBy: row.created_by, keyResults: (row.key_results || []).map((kr) => ({ id: kr.id, objectiveId: kr.objective_id, title: kr.title, unit: kr.unit, startValue: Number(kr.start_value), currentValue: Number(kr.current_value), targetValue: Number(kr.target_value) })) }));
}

export async function createObjective(input: z.input<typeof ObjectiveInput>): Promise<void> {
  const value = ObjectiveInput.parse(input);
  if (isLocalOsWorkspace(value.workspaceId)) { const current = readLocalList(objectivesKey(value.workspaceId), demoObjectives(value.workspaceId)); const id = crypto.randomUUID(); const objective: Objective = { id, workspaceId: value.workspaceId, title: value.title, description: value.description, status: "active", ownerId: "demo-user-1", startsAt: new Date().toISOString().slice(0, 10), dueAt: value.dueAt, createdBy: "demo-user-1", keyResults: [{ id: crypto.randomUUID(), objectiveId: id, title: value.keyResultTitle, unit: value.keyResultUnit, startValue: 0, currentValue: 0, targetValue: value.targetValue }] }; writeLocal(objectivesKey(value.workspaceId), [objective, ...current]); recordLocalActivity({ workspaceId: value.workspaceId, verb: "insert", objectType: "objectives", objectId: id, name: value.title }); return; }
  const { error } = await createSupabaseBrowserClient().rpc("create_workspace_objective", {
    target_workspace: value.workspaceId,
    objective_title: value.title,
    objective_description: value.description,
    objective_due_at: value.dueAt,
    key_result_title: value.keyResultTitle,
    key_result_target: value.targetValue,
  });
  if (error) throw new Error(error.message);
}

export async function updateObjectiveStatus(workspaceId: string, objectiveId: string, status: Objective["status"]): Promise<void> {
  if (isLocalOsWorkspace(workspaceId)) {
    const current = readLocalList(objectivesKey(workspaceId), demoObjectives(workspaceId)).map((obj) =>
      obj.id === objectiveId ? { ...obj, status } : obj
    );
    writeLocal(objectivesKey(workspaceId), current);
    return;
  }
  const { error } = await createSupabaseBrowserClient()
    .from("objectives")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", objectiveId)
    .eq("workspace_id", workspaceId);
  if (error) throw new Error(error.message);
}

export async function updateObjective(
  workspaceId: string,
  objectiveId: string,
  patch: { title: string; description: string; dueAt: string | null },
): Promise<void> {
  const cleanTitle = patch.title.trim();
  if (!cleanTitle) throw new Error("Objective title is required");
  if (isLocalOsWorkspace(workspaceId)) {
    const current = readLocalList(objectivesKey(workspaceId), demoObjectives(workspaceId)).map((obj) =>
      obj.id === objectiveId ? { ...obj, title: cleanTitle, description: patch.description.trim(), dueAt: patch.dueAt } : obj,
    );
    writeLocal(objectivesKey(workspaceId), current);
    recordLocalActivity({ workspaceId, verb: "update", objectType: "objectives", objectId: objectiveId, name: cleanTitle });
    return;
  }
  const { error } = await createSupabaseBrowserClient()
    .from("objectives")
    .update({ title: cleanTitle, description: patch.description.trim(), due_at: patch.dueAt, updated_at: new Date().toISOString() })
    .eq("id", objectiveId)
    .eq("workspace_id", workspaceId);
  if (error) throw new Error(error.message);
}

export async function deleteObjective(workspaceId: string, objectiveId: string): Promise<void> {
  if (isLocalOsWorkspace(workspaceId)) {
    const current = readLocalList(objectivesKey(workspaceId), demoObjectives(workspaceId)).filter((obj) => obj.id !== objectiveId);
    writeLocal(objectivesKey(workspaceId), current);
    return;
  }
  const { error } = await createSupabaseBrowserClient()
    .from("objectives")
    .delete()
    .eq("id", objectiveId)
    .eq("workspace_id", workspaceId);
  if (error) throw new Error(error.message);
}

export async function addKeyResult(input: z.input<typeof KeyResultInput>): Promise<void> {
  const value = KeyResultInput.parse(input);
  if (isLocalOsWorkspace(value.workspaceId)) {
    const nextKr: KeyResult = {
      id: crypto.randomUUID(),
      objectiveId: value.objectiveId,
      title: value.title,
      unit: value.unit,
      startValue: 0,
      currentValue: 0,
      targetValue: value.targetValue,
    };
    const current = readLocalList(objectivesKey(value.workspaceId), demoObjectives(value.workspaceId)).map((obj) =>
      obj.id === value.objectiveId ? { ...obj, keyResults: [...obj.keyResults, nextKr] } : obj
    );
    writeLocal(objectivesKey(value.workspaceId), current);
    return;
  }
  const { error } = await createSupabaseBrowserClient().from("key_results").insert({
    workspace_id: value.workspaceId,
    objective_id: value.objectiveId,
    title: value.title,
    unit: value.unit,
    start_value: 0,
    current_value: 0,
    target_value: value.targetValue,
  });
  if (error) throw new Error(error.message);
}

export async function deleteKeyResult(workspaceId: string, objectiveId: string, keyResultId: string): Promise<void> {
  if (isLocalOsWorkspace(workspaceId)) {
    const current = readLocalList(objectivesKey(workspaceId), demoObjectives(workspaceId)).map((obj) =>
      obj.id === objectiveId ? { ...obj, keyResults: obj.keyResults.filter((kr) => kr.id !== keyResultId) } : obj
    );
    writeLocal(objectivesKey(workspaceId), current);
    return;
  }
  const { error } = await createSupabaseBrowserClient()
    .from("key_results")
    .delete()
    .eq("id", keyResultId)
    .eq("objective_id", objectiveId)
    .eq("workspace_id", workspaceId);
  if (error) throw new Error(error.message);
}

export async function updateKeyResult(workspaceId: string, objectiveId: string, keyResultId: string, currentValue: number): Promise<void> {
  if (!Number.isFinite(currentValue)) throw new Error("Progress must be a number");
  if (isLocalOsWorkspace(workspaceId)) { const current = readLocalList(objectivesKey(workspaceId), demoObjectives(workspaceId)).map((objective) => objective.id === objectiveId ? { ...objective, keyResults: objective.keyResults.map((kr) => kr.id === keyResultId ? { ...kr, currentValue } : kr) } : objective); writeLocal(objectivesKey(workspaceId), current); return; }
  const { error } = await createSupabaseBrowserClient().from("key_results").update({ current_value: currentValue, updated_at: new Date().toISOString() }).eq("id", keyResultId).eq("workspace_id", workspaceId).eq("objective_id", objectiveId);
  if (error) throw new Error(error.message);
}

export async function fetchNotifications(): Promise<WorkspaceNotification[]> {
  const readMap = readLocal<Record<string, string>>(readNotificationsKey, {});
  const demoFallback: WorkspaceNotification[] = [
    {
      id: "notification-demo",
      title: "Welcome to CrewVilla",
      body: "Your workspace operating system is ready.",
      kind: "welcome",
      readAt: readMap["notification-demo"] ?? null,
      createdAt: new Date().toISOString(),
    },
  ];
  if (!hasSupabaseConfig) return demoFallback;
  const supabase = createSupabaseBrowserClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return demoFallback;
  const { data, error } = await supabase.from("notifications").select("id, title, body, kind, read_at, created_at").order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  return (data || []).map((row) => ({ id: row.id, title: row.title, body: row.body, kind: row.kind, readAt: row.read_at, createdAt: row.created_at }));
}

export async function markNotificationRead(id: string): Promise<void> {
  const now = new Date().toISOString();
  const readMap = readLocal<Record<string, string>>(readNotificationsKey, {});
  writeLocal(readNotificationsKey, { ...readMap, [id]: now });
  if (!hasSupabaseConfig) return;
  const supabase = createSupabaseBrowserClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { error } = await supabase.from("notifications").update({ read_at: now }).eq("id", id);
  if (error) throw new Error(error.message);
}
