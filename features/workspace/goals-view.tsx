"use client";

import { CheckCircle2, Loader2, Minus, Plus, RefreshCw, Target, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { createObjective, fetchObjectives, updateKeyResult, type Objective } from "./operating-system-service";

const progress = (objective: Objective) => objective.keyResults.length ? Math.round(objective.keyResults.reduce((sum, kr) => sum + Math.max(0, Math.min(1, (kr.currentValue - kr.startValue) / Math.max(1, kr.targetValue - kr.startValue))), 0) / objective.keyResults.length * 100) : 0;

export function GoalsView({ workspaceId }: { workspaceId: string }) {
  const [objectives, setObjectives] = useState<Objective[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [krTitle, setKrTitle] = useState("");
  const [target, setTarget] = useState(100);

  const reload = useCallback(async () => {
    setLoading(true);
    try { setObjectives(await fetchObjectives(workspaceId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load goals"); }
    finally { setLoading(false); }
  }, [workspaceId]);

  useEffect(() => { void reload(); }, [reload]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await createObjective({ workspaceId, title, description, dueAt: dueAt || null, keyResultTitle: krTitle, targetValue: target });
      setOpen(false);
      setTitle(""); setDescription(""); setDueAt(""); setKrTitle(""); setTarget(100);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create objective");
    } finally {
      setSaving(false);
    }
  };

  const changeProgress = async (objective: Objective, krId: string, value: number) => {
    const safeValue = Math.max(0, value);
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

  return <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-7">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="text-xs font-bold tracking-[.18em] text-[#4b7a5e]">OBJECTIVES & KEY RESULTS</div>
        <h2 className="mt-2 text-3xl font-bold">Company goals</h2>
        <p className="mt-1 text-sm text-[#68736b]">Connect weekly execution to measurable company outcomes.</p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => void reload()} disabled={loading}>
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
        </Button>
        <Button onClick={() => setOpen(true)}><Plus size={17} /> New objective</Button>
      </div>
    </div>
    {error && <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">{error}</div>}
    {loading ? <div className="grid place-items-center p-16"><Loader2 className="animate-spin" /></div> : objectives.length === 0 ? (
      <div className="rounded-[24px] border border-dashed border-black/15 bg-white/50 p-12 text-center text-[#68736b]">
        <Target className="mx-auto mb-3 text-black/25" size={36} />
        <h3 className="text-base font-bold text-[#17211b]">No objectives yet</h3>
        <p className="mt-1 text-sm">Set a measurable quarterly objective to keep the team aligned.</p>
        <Button className="mt-4" onClick={() => setOpen(true)}><Plus size={16} /> New objective</Button>
      </div>
    ) : (
      <div className="space-y-4">
        {objectives.map((objective) => {
          const pct = progress(objective);
          return (
            <article key={objective.id} className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    {pct >= 100 ? <CheckCircle2 size={18} className="text-emerald-600" /> : <Target size={18} className="text-[#4b7a5e]" />}
                    <h3 className="font-bold">{objective.title}</h3>
                    {pct >= 100 && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Completed</span>}
                  </div>
                  <p className="mt-2 text-sm text-[#68736b]">{objective.description}</p>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold tabular-nums">{pct}%</div>
                  <div className="text-[10px] uppercase text-[#68736b]">overall progress</div>
                </div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-black/5">
                <div className="h-full rounded-full bg-[#c8f560] transition-all duration-300" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-4 space-y-2">
                {objective.keyResults.map((kr) => (
                  <div key={kr.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-black/[.025] p-3">
                    <TrendingUp size={16} className="text-[#4b7a5e]" />
                    <span className="min-w-48 flex-1 text-sm font-medium">{kr.title}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Decrease ${kr.title}`}
                        onClick={() => void changeProgress(objective, kr.id, kr.currentValue - 1)}
                        className="grid h-8 w-8 place-items-center rounded-lg border border-black/10 bg-white text-[#173f2b] hover:bg-black/5"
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
                        className="grid h-8 w-8 place-items-center rounded-lg border border-black/10 bg-white text-[#173f2b] hover:bg-black/5"
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                    <span className="text-xs text-[#68736b]">/ {kr.targetValue}</span>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    )}
    <Dialog open={open} title="Create an objective" onClose={() => setOpen(false)}><form className="space-y-4" onSubmit={submit}><Input label="Objective" value={title} onChange={setTitle} placeholder="Launch a lovable private beta" /><Input label="Description" value={description} onChange={setDescription} placeholder="What outcome matters and why?" /><label className="block text-sm font-semibold">Due date<input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="input mt-2" /></label><Input label="First key result" value={krTitle} onChange={setKrTitle} placeholder="Activate 20 startup teams" /><label className="block text-sm font-semibold">Target value<input type="number" min="1" value={target} onChange={(e) => setTarget(Number(e.target.value))} className="input mt-2" /></label><Button type="submit" className="w-full" disabled={saving || !title || !krTitle}>{saving ? <Loader2 className="animate-spin" size={17} /> : <Target size={17} />} Create objective</Button></form></Dialog>
  </div>;
}
function Input({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) { return <label className="block text-sm font-semibold">{label}<input required value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="input mt-2" /></label>; }
