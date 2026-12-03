"use client";

import { BarChart3, CheckCircle2, Clock3, FolderKanban, Loader2, RefreshCw, Target } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { fetchWorkspaceProjects, fetchWorkspaceTasks } from "./project-service";
import { fetchMeetings, fetchObjectives } from "./operating-system-service";

type Metrics = {
  projects: number;
  tasks: number;
  completed: number;
  overdue: number;
  meetings: number;
  objectives: number;
  avgGoalProgress: number;
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
};

export function AnalyticsView({ workspaceId }: { workspaceId: string }) {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [projects, tasks, meetings, objectives] = await Promise.all([
        fetchWorkspaceProjects(workspaceId),
        fetchWorkspaceTasks(workspaceId),
        fetchMeetings(workspaceId),
        fetchObjectives(workspaceId),
      ]);
      const goalRates = objectives.map((obj) =>
        obj.keyResults.length
          ? obj.keyResults.reduce(
              (sum, kr) => sum + Math.max(0, Math.min(1, (kr.currentValue - kr.startValue) / Math.max(1, kr.targetValue - kr.startValue))),
              0
            ) / obj.keyResults.length
          : 0
      );
      const avgGoalProgress = goalRates.length ? Math.round((goalRates.reduce((a, b) => a + b, 0) / goalRates.length) * 100) : 0;
      setMetrics({
        projects: projects.filter((project) => project.status === "active").length,
        tasks: tasks.length,
        completed: tasks.filter((task) => task.status === "done").length,
        overdue: tasks.filter((task) => task.dueAt && task.status !== "done" && new Date(task.dueAt) < new Date()).length,
        meetings: meetings.filter((meeting) => new Date(meeting.startsAt) > new Date()).length,
        objectives: objectives.filter((objective) => objective.status === "active").length,
        avgGoalProgress,
        byStatus: tasks.reduce<Record<string, number>>((result, task) => ({ ...result, [task.status]: (result[task.status] || 0) + 1 }), {}),
        byPriority: tasks.reduce<Record<string, number>>((result, task) => ({ ...result, [task.priority]: (result[task.priority] || 0) + 1 }), {}),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load analytics");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => { void load(); }, [load]);

  if (error) return <div className="p-7 text-red-700">{error}</div>;
  if (!metrics) return <div className="grid h-full place-items-center"><Loader2 className="animate-spin" /></div>;
  const completion = metrics.tasks ? Math.round(metrics.completed / metrics.tasks * 100) : 0;
  const statuses = [["Todo", metrics.byStatus.todo || 0, "#94a3b8"], ["In progress", metrics.byStatus.in_progress || 0, "#60a5fa"], ["Review", metrics.byStatus.in_review || 0, "#f59e0b"], ["Done", metrics.byStatus.done || 0, "#52aa72"]] as const;
  const priorities = [["Urgent", metrics.byPriority.urgent || 0, "#ef4444"], ["High", metrics.byPriority.high || 0, "#ff8a4c"], ["Medium", metrics.byPriority.medium || 0, "#64748b"], ["Low", metrics.byPriority.low || 0, "#cbd5e1"]] as const;

  return <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-7">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 text-xs font-bold tracking-[.18em] text-[#4b7a5e]"><BarChart3 size={15} /> EXECUTIVE ANALYTICS</div>
        <h2 className="mt-2 text-3xl font-bold">Operating pulse</h2>
        <p className="mt-1 text-sm text-[#68736b]">A live read of execution health across this workspace.</p>
      </div>
      <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
        <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
      </Button>
    </div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Metric icon={FolderKanban} label="Active projects" value={metrics.projects} /><Metric icon={CheckCircle2} label="Task completion" value={`${completion}%`} /><Metric icon={Target} label="Goal attainment" value={`${metrics.avgGoalProgress}%`} /><Metric icon={Clock3} label="Upcoming meetings" value={metrics.meetings} /></div>
    <div className="grid gap-4 lg:grid-cols-3">
      <section className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5">
        <h3 className="font-bold">Workflow distribution</h3>
        <div className="mt-6 space-y-4">{statuses.map(([label, count, color]) => <div key={label}><div className="mb-1.5 flex justify-between text-xs"><span>{label}</span><strong>{count}</strong></div><div className="h-2 rounded-full bg-black/5"><div className="h-full rounded-full transition-all" style={{ width: `${metrics.tasks ? Math.max(4, count / metrics.tasks * 100) : 0}%`, background: color }} /></div></div>)}</div>
      </section>
      <section className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5">
        <h3 className="font-bold">Priority mix</h3>
        <div className="mt-6 space-y-4">{priorities.map(([label, count, color]) => <div key={label}><div className="mb-1.5 flex justify-between text-xs"><span>{label}</span><strong>{count}</strong></div><div className="h-2 rounded-full bg-black/5"><div className="h-full rounded-full transition-all" style={{ width: `${metrics.tasks ? Math.max(4, count / metrics.tasks * 100) : 0}%`, background: color }} /></div></div>)}</div>
      </section>
      <section className="rounded-[24px] bg-[#173f2b] p-5 text-white flex flex-col justify-between">
        <div>
          <div className="text-xs uppercase tracking-wider text-white/50">Attention</div>
          <div className="mt-5 text-5xl font-bold text-[#c8f560]">{metrics.overdue}</div>
          <div className="mt-2 font-semibold">overdue task{metrics.overdue === 1 ? "" : "s"}</div>
          <p className="mt-3 text-sm leading-6 text-white/60">Keep the number near zero by assigning owners and realistic deadlines.</p>
        </div>
        <div className="mt-4 border-t border-white/10 pt-3 text-xs text-white/60">
          {metrics.objectives} active OKR{metrics.objectives === 1 ? "" : "s"} tracked
        </div>
      </section>
    </div>
  </div>;
}
function Metric({ icon: Icon, label, value }: { icon: typeof BarChart3; label: string; value: string | number }) { return <div className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5"><div className="flex items-center justify-between text-sm text-[#68736b]"><span>{label}</span><Icon size={18} /></div><div className="mt-4 text-4xl font-bold tabular-nums">{value}</div></div>; }
