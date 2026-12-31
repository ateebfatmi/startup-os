"use client";

import { CheckCircle2, Loader2, Minus, Plus, RefreshCw, RotateCcw, Target, Trash2, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  addKeyResult,
  createObjective,
  deleteKeyResult,
  deleteObjective,
  fetchObjectives,
  updateKeyResult,
  updateObjective,
  updateObjectiveStatus,
  type KeyResult,
  type Objective,
} from "./operating-system-service";

const progress = (objective: Objective) => objective.keyResults.length ? Math.round(objective.keyResults.reduce((sum, kr) => sum + Math.max(0, Math.min(1, (kr.currentValue - kr.startValue) / Math.max(1, kr.targetValue - kr.startValue))), 0) / objective.keyResults.length * 100) : 0;

function formatKrValue(value: number, unit: KeyResult["unit"]) {
  if (unit === "percent") return `${value}%`;
  if (unit === "currency") return `$${value.toLocaleString()}`;
  return String(value);
}

export function GoalsView({ workspaceId }: { workspaceId: string }) {
  const [objectives, setObjectives] = useState<Objective[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "completed">("all");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [krTitle, setKrTitle] = useState("");
  const [target, setTarget] = useState(100);
  const [krUnit, setKrUnit] = useState<KeyResult["unit"]>("number");
  const [addingKrForId, setAddingKrForId] = useState<string | null>(null);
  const [extraKrTitle, setExtraKrTitle] = useState("");
  const [extraKrTarget, setExtraKrTarget] = useState(100);
  const [extraKrUnit, setExtraKrUnit] = useState<KeyResult["unit"]>("number");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingObjective, setEditingObjective] = useState<Objective | null>(null);
  const [editObjTitle, setEditObjTitle] = useState("");
  const [editObjDesc, setEditObjDesc] = useState("");
  const [editObjDue, setEditObjDue] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try { setObjectives(await fetchObjectives(workspaceId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load goals"); }
    finally { setLoading(false); }
  }, [workspaceId]);

  useEffect(() => { void reload(); }, [reload]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !krTitle.trim() || !Number.isFinite(target) || target <= 0) return;
    setSaving(true);
    setError(null);
    try {
      await createObjective({ workspaceId, title: title.trim(), description: description.trim(), dueAt: dueAt || null, keyResultTitle: krTitle.trim(), targetValue: target, keyResultUnit: krUnit });
      setOpen(false);
      setTitle(""); setDescription(""); setDueAt(""); setKrTitle(""); setTarget(100); setKrUnit("number");
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create objective");
    } finally {
      setSaving(false);
    }
  };

  const submitExtraKeyResult = async (event: React.FormEvent, objectiveId: string) => {
    event.preventDefault();
    if (!extraKrTitle.trim() || extraKrTarget <= 0) return;
    setSaving(true);
    setError(null);
    try {
      await addKeyResult({
        workspaceId,
        objectiveId,
        title: extraKrTitle.trim(),
        targetValue: extraKrTarget,
        unit: extraKrUnit,
      });
      setAddingKrForId(null);
      setExtraKrTitle("");
      setExtraKrTarget(100);
      setExtraKrUnit("number");
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add key result");
    } finally {
      setSaving(false);
    }
  };

  const changeProgress = async (objective: Objective, krId: string, value: number) => {
    const safeValue = Number.isFinite(value) ? Math.max(0, value) : 0;
    setObjectives((prev) =>
      prev.map((obj) =>
        obj.id === objective.id
          ? { ...obj, keyResults: obj.keyResults.map((kr) => (kr.id === krId ? { ...kr, currentValue: safeValue } : kr)) }
          : obj
      )
    );
    try {
      await updateKeyResult(workspaceId, objective.id, krId, safeValue);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update progress");
      await reload();
    }
  };

  const toggleObjectiveStatus = async (objective: Objective) => {
    const isCompleted = objective.status === "completed";
    const nextStatus = isCompleted ? "active" : "completed";
    setError(null);
    try {
      await updateObjectiveStatus(workspaceId, objective.id, nextStatus);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update objective status");
    }
  };

  const handleDeleteObjective = async (objectiveId: string) => {
    setError(null);
    try {
      await deleteObjective(workspaceId, objectiveId);
      setConfirmDeleteId(null);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete objective");
    }
  };

  const submitEditObjective = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingObjective || !editObjTitle.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await updateObjective(workspaceId, editingObjective.id, {
        title: editObjTitle.trim(),
        description: editObjDesc.trim(),
        dueAt: editObjDue || null,
      });
      setEditingObjective(null);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update objective");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteKr = async (objectiveId: string, krId: string) => {
    setError(null);
    try {
      await deleteKeyResult(workspaceId, objectiveId, krId);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete key result");
    }
  };

  const visibleObjectives = objectives.filter((objective) => {
    const done = objective.status === "completed" || progress(objective) >= 100;
    if (statusFilter === "active") return !done;
    if (statusFilter === "completed") return done;
    return true;
  });

  return <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-7">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="text-xs font-bold tracking-[.18em] text-[#4b7a5e]">OBJECTIVES & KEY RESULTS</div>
        <h2 className="mt-2 text-3xl font-bold">Company goals</h2>
        <p className="mt-1 text-sm text-[#68736b]">Connect weekly execution to measurable company outcomes.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-black/10 bg-white p-0.5 text-xs font-semibold">
          {(["all", "active", "completed"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={statusFilter === tab}
              onClick={() => setStatusFilter(tab)}
              className={`rounded-lg px-2.5 py-1 capitalize cursor-pointer ${
                statusFilter === tab ? "bg-[#173f2b] text-[#c8f560]" : "text-[#526057]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" onClick={() => void reload()} disabled={loading}>
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
        </Button>
        <Button onClick={() => setOpen(true)}><Plus size={17} /> New objective</Button>
      </div>
    </div>
    {error && <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">{error}</div>}
    {loading ? <div className="grid place-items-center p-16"><Loader2 className="animate-spin" /></div> : visibleObjectives.length === 0 ? (
      <div className="rounded-[24px] border border-dashed border-black/15 bg-white/50 p-12 text-center text-[#68736b]">
        <Target className="mx-auto mb-3 text-black/25" size={36} />
        <h3 className="text-base font-bold text-[#17211b]">{objectives.length ? "No matching objectives" : "No objectives yet"}</h3>
        <p className="mt-1 text-sm">{objectives.length ? "Try switching the status filter or add a new objective." : "Set a measurable quarterly objective to keep the team aligned."}</p>
        <Button className="mt-4" onClick={() => setOpen(true)}><Plus size={16} /> New objective</Button>
      </div>
    ) : (
      <div className="space-y-4">
        {visibleObjectives.map((objective) => {
          const pct = progress(objective);
          const isCompleted = objective.status === "completed" || pct >= 100;
          return (
            <article key={objective.id} className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {isCompleted ? <CheckCircle2 size={18} className="text-emerald-600" /> : <Target size={18} className="text-[#4b7a5e]" />}
                    <h3 className="font-bold">{objective.title}</h3>
                    {isCompleted && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Completed</span>}
                    {objective.dueAt && (
                      <span className="rounded-full bg-black/5 px-2 py-0.5 text-[10px] font-semibold text-[#68736b]">
                        Due {new Date(objective.dueAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-[#68736b]">{objective.description}</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingObjective(objective);
                        setEditObjTitle(objective.title);
                        setEditObjDesc(objective.description || "");
                        setEditObjDue(objective.dueAt ? objective.dueAt.slice(0, 10) : "");
                      }}
                      className="rounded-xl border border-black/10 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#17211b] hover:bg-black/5 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleObjectiveStatus(objective)}
                      title={objective.status === "completed" ? "Reopen objective" : "Mark completed"}
                      className="inline-flex items-center gap-1 rounded-xl border border-black/10 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#17211b] hover:bg-black/5 cursor-pointer"
                    >
                      {objective.status === "completed" ? <><RotateCcw size={12} /> Reopen</> : <><CheckCircle2 size={12} /> Complete</>}
                    </button>
                    {confirmDeleteId === objective.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[#68736b] hover:bg-black/5 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteObjective(objective.id)}
                          className="rounded-lg bg-[#b64b3e] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#9f3f34] cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete objective ${objective.title}`}
                        onClick={() => setConfirmDeleteId(objective.id)}
                        className="grid h-8 w-8 place-items-center rounded-xl text-[#8b4a43] hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold tabular-nums">{pct}%</div>
                    <div className="text-[10px] uppercase text-[#68736b]">overall progress</div>
                  </div>
                </div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-black/5">
                <div className="h-full rounded-full bg-[#c8f560] transition-all duration-300" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-4 space-y-2">
                {objective.keyResults.map((kr) => {
                  const krPct = Math.round(Math.max(0, Math.min(1, (kr.currentValue - kr.startValue) / Math.max(1, kr.targetValue - kr.startValue))) * 100);
                  return (
                  <div key={kr.id} className="rounded-2xl bg-black/[.025] p-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <TrendingUp size={16} className="text-[#4b7a5e]" />
                      <span className="min-w-48 flex-1 text-sm font-medium">{kr.title}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#315e45]">{krPct}%</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Decrease ${kr.title}`}
                          onClick={() => void changeProgress(objective, kr.id, kr.currentValue - 1)}
                          className="grid h-8 w-8 place-items-center rounded-lg border border-black/10 bg-white text-[#173f2b] hover:bg-black/5 cursor-pointer"
                        >
                          <Minus size={13} />
                        </button>
                        <input
                          aria-label={`Progress for ${kr.title}`}
                          type="number"
                          value={kr.currentValue}
                          onChange={(e) => void changeProgress(objective, kr.id, Number(e.target.value))}
                          className="w-20 rounded-lg border border-black/10 bg-white px-2 py-1 text-right text-sm tabular-nums"
                        />
                        <button
                          type="button"
                          aria-label={`Increase ${kr.title}`}
                          onClick={() => void changeProgress(objective, kr.id, kr.currentValue + 1)}
                          className="grid h-8 w-8 place-items-center rounded-lg border border-black/10 bg-white text-[#173f2b] hover:bg-black/5 cursor-pointer"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                      <span className="min-w-16 text-right text-xs text-[#68736b]">/ {formatKrValue(kr.targetValue, kr.unit)}</span>
                      {objective.keyResults.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove key result ${kr.title}`}
                          onClick={() => void handleDeleteKr(objective.id, kr.id)}
                          className="grid h-7 w-7 place-items-center rounded-lg text-[#8b4a43] hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[.06]">
                      <div className="h-full rounded-full bg-[#315e45] transition-all duration-300" style={{ width: `${krPct}%` }} />
                    </div>
                  </div>
                  );
                })}
              </div>
              {addingKrForId === objective.id ? (
                <form
                  onSubmit={(event) => void submitExtraKeyResult(event, objective.id)}
                  className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-black/10 bg-white p-3"
                >
                  <input
                    required
                    value={extraKrTitle}
                    onChange={(e) => setExtraKrTitle(e.target.value)}
                    placeholder="Key result metric (e.g. Reach 95% retention)"
                    className="min-w-48 flex-1 rounded-xl border border-black/10 px-3 py-1.5 text-xs outline-none focus:border-[#173f2b]"
                  />
                  <input
                    type="number"
                    min="1"
                    required
                    value={extraKrTarget}
                    onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) setExtraKrTarget(Math.max(1, n)); }}
                    aria-label="Target value"
                    className="w-24 rounded-xl border border-black/10 px-2.5 py-1.5 text-xs outline-none focus:border-[#173f2b]"
                  />
                  <select
                    value={extraKrUnit}
                    onChange={(e) => setExtraKrUnit(e.target.value as KeyResult["unit"])}
                    className="rounded-xl border border-black/10 bg-white px-2.5 py-1.5 text-xs outline-none"
                  >
                    <option value="number">Count</option>
                    <option value="percent">Percent (%)</option>
                    <option value="currency">Currency ($)</option>
                  </select>
                  <Button type="submit" size="sm" disabled={saving}>Add KR</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setAddingKrForId(null)}>Cancel</Button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAddingKrForId(objective.id);
                    setExtraKrTitle("");
                    setExtraKrTarget(100);
                    setExtraKrUnit("number");
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold text-[#315e45] hover:bg-black/5 cursor-pointer"
                >
                  <Plus size={13} /> Add key result
                </button>
              )}
            </article>
          );
        })}
      </div>
    )}
    <Dialog open={open} title="Create an objective" onClose={() => setOpen(false)}><form className="space-y-4" onSubmit={submit}><Input label="Objective" value={title} onChange={setTitle} placeholder="Launch a lovable private beta" /><Input label="Description" value={description} onChange={setDescription} placeholder="What outcome matters and why?" /><label className="block text-sm font-semibold">Due date<input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="input mt-2" /></label><Input label="First key result" value={krTitle} onChange={setKrTitle} placeholder="Activate 20 startup teams" /><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-semibold">Target value<input type="number" min="1" value={target} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) setTarget(Math.max(1, n)); }} className="input mt-2" /></label><label className="block text-sm font-semibold">Unit<select value={krUnit} onChange={(e) => setKrUnit(e.target.value as KeyResult["unit"])} className="input mt-2"><option value="number">Count</option><option value="percent">Percent (%)</option><option value="currency">Currency ($)</option></select></label></div><Button type="submit" className="w-full" disabled={saving || !title.trim() || !krTitle.trim()}>{saving ? <Loader2 className="animate-spin" size={17} /> : <Target size={17} />} Create objective</Button></form></Dialog>
    <Dialog open={Boolean(editingObjective)} title="Edit objective" onClose={() => setEditingObjective(null)}>
      <form className="space-y-4" onSubmit={(e) => void submitEditObjective(e)}>
        <Input label="Objective" value={editObjTitle} onChange={setEditObjTitle} placeholder="Launch a lovable private beta" />
        <label className="block text-sm font-semibold">
          Description
          <textarea value={editObjDesc} onChange={(e) => setEditObjDesc(e.target.value)} className="mt-2 min-h-24 w-full rounded-xl border border-black/10 p-3 text-sm outline-none" />
        </label>
        <label className="block text-sm font-semibold">
          Due date
          <input type="date" value={editObjDue} onChange={(e) => setEditObjDue(e.target.value)} className="input mt-2" />
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setEditingObjective(null)}>Cancel</Button>
          <Button type="submit" disabled={saving || !editObjTitle.trim()}>
            {saving ? <Loader2 className="animate-spin" size={16} /> : "Save changes"}
          </Button>
        </div>
      </form>
    </Dialog>
  </div>;
}
function Input({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) { return <label className="block text-sm font-semibold">{label}<input required value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="input mt-2" /></label>; }
