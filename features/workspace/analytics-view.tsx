"use client";

import { BarChart3, CheckCircle2, Clock3, Download, FolderKanban, Loader2, RefreshCw, Target } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { fetchWorkspaceProjects, fetchWorkspaceTasks } from "./project-service";
import { fetchMeetings, fetchObjectives } from "./operating-system-service";

type ProjectBreakdown = {
  id: string;
  name: string;
  total: number;
  done: number;
  overdue: number;
  pct: number;
};

type AssigneeBreakdown = {
  name: string;
  total: number;
  done: number;
  pct: number;
};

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
  projectBreakdown: ProjectBreakdown[];
  assigneeBreakdown: AssigneeBreakdown[];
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
      const now = Date.now();
      const projectBreakdown: ProjectBreakdown[] = projects.map((project) => {
        const scoped = tasks.filter((t) => t.projectId === project.id);
        const done = scoped.filter((t) => t.status === "done").length;
        const overdue = scoped.filter((t) => t.dueAt && t.status !== "done" && new Date(t.dueAt).getTime() < now).length;
        return {
          id: project.id,
          name: project.name,
          total: scoped.length,
          done,
          overdue,
          pct: scoped.length ? Math.round((done / scoped.length) * 100) : 0,
        };
      });
      const assigneeMap = new Map<string, { total: number; done: number }>();
      for (const task of tasks) {
        const key = task.assigneeName || "Unassigned";
        const entry = assigneeMap.get(key) || { total: 0, done: 0 };
        entry.total += 1;
        if (task.status === "done") entry.done += 1;
        assigneeMap.set(key, entry);
      }
      const assigneeBreakdown: AssigneeBreakdown[] = [...assigneeMap.entries()]
        .map(([name, counts]) => ({
          name,
          total: counts.total,
          done: counts.done,
          pct: counts.total ? Math.round((counts.done / counts.total) * 100) : 0,
        }))
        .sort((a, b) => b.total - a.total);
      setMetrics({
        projects: projects.filter((project) => project.status === "active").length,
        tasks: tasks.length,
        completed: tasks.filter((task) => task.status === "done").length,
        overdue: tasks.filter((task) => task.dueAt && task.status !== "done" && new Date(task.dueAt).getTime() < now).length,
        meetings: meetings.filter((meeting) => new Date(meeting.startsAt).getTime() > now).length,
        objectives: objectives.filter((objective) => objective.status === "active").length,
        avgGoalProgress,
        byStatus: tasks.reduce<Record<string, number>>((result, task) => ({ ...result, [task.status]: (result[task.status] || 0) + 1 }), {}),
        byPriority: tasks.reduce<Record<string, number>>((result, task) => ({ ...result, [task.priority]: (result[task.priority] || 0) + 1 }), {}),
        projectBreakdown,
        assigneeBreakdown,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load analytics");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => { void load(); }, [load]);

  if (error) {
    return (
      <div className="mx-auto max-w-6xl p-4 md:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }
  if (!metrics) return <div className="grid h-full place-items-center"><Loader2 className="animate-spin" /></div>;
  const completion = metrics.tasks ? Math.round(metrics.completed / metrics.tasks * 100) : 0;
  const statuses = [["Todo", metrics.byStatus.todo || 0, "#94a3b8"], ["In progress", metrics.byStatus.in_progress || 0, "#60a5fa"], ["Review", metrics.byStatus.in_review || 0, "#f59e0b"], ["Done", metrics.byStatus.done || 0, "#52aa72"]] as const;
  const priorities = [["Urgent", metrics.byPriority.urgent || 0, "#ef4444"], ["High", metrics.byPriority.high || 0, "#ff8a4c"], ["Medium", metrics.byPriority.medium || 0, "#64748b"], ["Low", metrics.byPriority.low || 0, "#cbd5e1"]] as const;

  const sanitizeCsvCell = (cell: string) => {
    const safe = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
    return `"${safe.replaceAll('"', '""')}"`;
  };

  const exportCsv = () => {
    const rows = [
      ["Metric", "Value"],
      ["Active Projects", String(metrics.projects)],
      ["Total Tasks", String(metrics.tasks)],
      ["Completed Tasks", String(metrics.completed)],
      ["Completion Rate", `${completion}%`],
      ["Overdue Tasks", String(metrics.overdue)],
      ["Upcoming Meetings", String(metrics.meetings)],
      ["Active OKRs", String(metrics.objectives)],
      ["Average Goal Attainment", `${metrics.avgGoalProgress}%`],
      [],
      ["Project", "Done / Total", "Completion", "Overdue"],
      ...metrics.projectBreakdown.map((p) => [p.name, `${p.done}/${p.total}`, `${p.pct}%`, String(p.overdue)]),
      [],
      ["Teammate", "Done / Assigned", "Completion"],
      ...metrics.assigneeBreakdown.map((m) => [m.name, `${m.done}/${m.total}`, `${m.pct}%`]),
    ];
    const csv = rows.map((row) => row.map(sanitizeCsvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `crewvilla-pulse-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-7">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 text-xs font-bold tracking-[.18em] text-[#4b7a5e]"><BarChart3 size={15} /> EXECUTIVE ANALYTICS</div>
        <h2 className="mt-2 text-3xl font-bold">Operating pulse</h2>
        <p className="mt-1 text-sm text-[#68736b]">A live read of execution health across this workspace.</p>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={exportCsv}>
          <Download size={15} /> Export CSV
        </Button>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
        </Button>
      </div>
    </div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Metric icon={FolderKanban} label="Active projects" value={metrics.projects} /><Metric icon={CheckCircle2} label="Task completion" value={`${completion}%`} /><Metric icon={Target} label="Goal attainment" value={`${metrics.avgGoalProgress}%`} /><Metric icon={Clock3} label="Upcoming meetings" value={metrics.meetings} /></div>
    <div className="grid gap-4 lg:grid-cols-3">
      <section className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5">
        <h3 className="font-bold">Workflow distribution</h3>
        <div className="mt-6 space-y-4">{statuses.map(([label, count, color]) => <div key={label}><div className="mb-1.5 flex justify-between text-xs"><span>{label}</span><strong>{count}</strong></div><div className="h-2 rounded-full bg-black/5"><div className="h-full rounded-full transition-all" style={{ width: `${metrics.tasks && count > 0 ? Math.max(4, count / metrics.tasks * 100) : 0}%`, background: color }} /></div></div>)}</div>
      </section>
      <section className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5">
        <h3 className="font-bold">Priority mix</h3>
        <div className="mt-6 space-y-4">{priorities.map(([label, count, color]) => <div key={label}><div className="mb-1.5 flex justify-between text-xs"><span>{label}</span><strong>{count}</strong></div><div className="h-2 rounded-full bg-black/5"><div className="h-full rounded-full transition-all" style={{ width: `${metrics.tasks && count > 0 ? Math.max(4, count / metrics.tasks * 100) : 0}%`, background: color }} /></div></div>)}</div>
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
    {metrics.projectBreakdown.length > 0 && (
      <section className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5">
        <h3 className="font-bold">Project completion breakdown</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {metrics.projectBreakdown.map((project) => (
            <div key={project.id} className="rounded-2xl border border-black/[.06] bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-bold text-[#17211b]">{project.name}</span>
                <span className="text-xs font-bold tabular-nums text-[#315e45]">{project.pct}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[.06]">
                <div className="h-full rounded-full bg-[#173f2b] transition-all" style={{ width: `${project.pct}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-[#68736b]">
                <span>{project.done} / {project.total} tasks</span>
                {project.overdue > 0 && <span className="font-semibold text-red-600">{project.overdue} overdue</span>}
              </div>
            </div>
          ))}
        </div>
      </section>
    )}
    {metrics.assigneeBreakdown.length > 0 && (
      <section className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5">
        <h3 className="font-bold">Team workload</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {metrics.assigneeBreakdown.map((member) => (
            <div key={member.name} className="rounded-2xl border border-black/[.06] bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-bold text-[#17211b]">{member.name}</span>
                <span className="text-xs font-bold tabular-nums text-[#315e45]">{member.pct}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[.06]">
                <div className="h-full rounded-full bg-[#52aa72] transition-all" style={{ width: `${member.pct}%` }} />
              </div>
              <div className="mt-2 text-[11px] text-[#68736b]">
                {member.done} / {member.total} assigned tasks completed
              </div>
            </div>
          ))}
        </div>
      </section>
    )}
  </div>;
}
function Metric({ icon: Icon, label, value }: { icon: typeof BarChart3; label: string; value: string | number }) { return <div className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5"><div className="flex items-center justify-between text-sm text-[#68736b]"><span>{label}</span><Icon size={18} /></div><div className="mt-4 text-4xl font-bold tabular-nums">{value}</div></div>; }
