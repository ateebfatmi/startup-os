"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CalendarDays,
  Check,
  FolderKanban,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { initialsFor } from "@/features/auth/auth-utils";
import { useWorkspaceRecords } from "./workspace-data-provider";
import type { Project, ProjectStatus, TaskPriority } from "./project-types";
import {
  createProject,
  deleteProject,
  updateProject,
} from "./project-service";
import { hasSupabaseConfig } from "@/lib/supabase/client";
import { isLocalWorkspaceId } from "./workspace-service";

const STATUS_BADGES: Record<ProjectStatus, { label: string; style: string }> = {
  active: { label: "Active", style: "bg-[#c8f560] text-[#173f2b] font-bold" },
  planned: { label: "Planned", style: "bg-blue-100 text-blue-800 font-semibold" },
  paused: { label: "Paused", style: "bg-amber-100 text-amber-800 font-semibold" },
  completed: { label: "Completed", style: "bg-emerald-100 text-emerald-800 font-semibold" },
  archived: { label: "Archived", style: "bg-gray-100 text-gray-700 font-semibold" },
};

const PRIORITY_BADGES: Record<TaskPriority, { label: string; style: string }> = {
  urgent: { label: "Urgent", style: "bg-red-100 text-red-800 font-bold" },
  high: { label: "High", style: "bg-[#ffe0d1] text-[#8a3d24] font-semibold" },
  medium: { label: "Medium", style: "bg-black/5 text-[#4a5568]" },
  low: { label: "Low", style: "bg-gray-100 text-gray-600" },
};

export function ProjectsView({
  onSelectProject,
}: {
  onSelectProject?: (projectId: string) => void;
}) {
  const { workspaceId, projects, tasks, loading, error: recordsError, reload } = useWorkspaceRecords();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | "all">("all");
  const [sortBy, setSortBy] = useState<"updated" | "priority" | "due" | "name">("updated");
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("active");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [dueAt, setDueAt] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const openCreateModal = () => {
    setEditingProject(null);
    setName("");
    setDescription("");
    setStatus("active");
    setPriority("medium");
    setDueAt("");
    setModalOpen(true);
  };

  const openEditModal = (proj: Project) => {
    setEditingProject(proj);
    setName(proj.name);
    setDescription(proj.description);
    setStatus(proj.status);
    setPriority(proj.priority);
    setDueAt(proj.dueAt ? proj.dueAt.slice(0, 10) : "");
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const parsedDue = dueAt ? new Date(dueAt) : null;
      const normalizedDue = parsedDue && !Number.isNaN(parsedDue.getTime()) ? parsedDue.toISOString() : null;
      if (editingProject) {
        await updateProject({
          workspaceId,
          projectId: editingProject.id,
          name: name.trim(),
          description: description.trim(),
          status,
          priority,
          dueAt: normalizedDue,
        });
        setSuccess("Project updated successfully");
      } else {
        await createProject({
          workspaceId,
          name: name.trim(),
          description: description.trim(),
          status,
          priority,
          dueAt: normalizedDue,
        });
        setSuccess("Project created successfully");
      }
      setModalOpen(false);
      await reload();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save project";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingProject) return;
    setDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      await deleteProject(workspaceId, deletingProject.id);
      setSuccess(`Deleted "${deletingProject.name}"`);
      setDeletingProject(null);
      await reload();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete project";
      setError(msg);
    } finally {
      setDeleting(false);
    }
  };

  const PRIORITY_WEIGHT: Record<TaskPriority, number> = { urgent: 4, high: 3, medium: 2, low: 1 };
  const filteredProjects = projects
    .filter((proj) => {
      if (statusFilter !== "all" && proj.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!proj.name.toLowerCase().includes(q) && !proj.description.toLowerCase().includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "priority") return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "due") {
        const aTime = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
        return aTime - bTime;
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-7">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <Badge className="bg-[#e0edbe] text-[#39571c]">PROJECT PORTFOLIO</Badge>
            {(!hasSupabaseConfig || isLocalWorkspaceId(workspaceId)) && (
              <Badge className="bg-[#ffeedd] text-[#a84b17]">Local Demo Data</Badge>
            )}
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-[#17211b]">Projects</h2>
          <p className="mt-1 text-sm text-[#68736b]">
            Track strategy, milestones, and high-impact workspace initiatives.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => { setError(null); void reload(); }} disabled={loading}>
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
          <Button onClick={openCreateModal}>
            <Plus size={17} /> New project
          </Button>
        </div>
      </div>

      {/* Messages */}
      <AnimatePresence>
        {(error || recordsError) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle size={18} className="shrink-0" />
              <span>{error || recordsError}</span>
            </div>
            <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
              <X size={16} />
            </button>
          </motion.div>
        )}
        {success && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-center justify-between rounded-2xl border border-green-200 bg-emerald-50 p-4 text-sm text-emerald-800"
          >
            <div className="flex items-center gap-2.5">
              <Check size={18} className="shrink-0" />
              <span>{success}</span>
            </div>
            <button type="button" onClick={() => setSuccess(null)} aria-label="Dismiss message">
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Portfolio Summary */}
      {projects.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-black/[.07] bg-[#fffdf7] p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#68736b]">Active Projects</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#17211b]">
              {projects.filter((p) => p.status === "active").length}
              <span className="ml-1 text-xs font-medium text-[#68736b]">/ {projects.length}</span>
            </div>
          </div>
          <div className="rounded-2xl border border-black/[.07] bg-[#fffdf7] p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#68736b]">Total Tasks</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#17211b]">{tasks.length}</div>
          </div>
          <div className="rounded-2xl border border-black/[.07] bg-[#fffdf7] p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#68736b]">Portfolio Completion</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#173f2b]">
              {tasks.length ? Math.round((tasks.filter((t) => t.status === "done").length / tasks.length) * 100) : 0}%
            </div>
          </div>
          <div className="rounded-2xl border border-black/[.07] bg-[#fffdf7] p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#68736b]">Overdue Tasks</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-red-700">
              {tasks.filter((t) => t.dueAt && t.status !== "done" && new Date(t.dueAt).getTime() < Date.now()).length}
            </div>
          </div>
        </div>
      )}

      {/* Filters & Search */}
      {projects.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[.08] bg-[#fffdf7] p-2.5 text-xs shadow-sm">
          <div className="flex flex-wrap gap-1">
            {(["all", "active", "planned", "paused", "completed"] as const).map((tab) => (
              <button
                type="button"
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`rounded-xl px-3 py-1.5 font-bold capitalize transition cursor-pointer ${
                  statusFilter === tab ? "bg-[#173f2b] text-[#c8f560]" : "text-[#68736b] hover:bg-black/5"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Sort projects"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "updated" | "priority" | "due" | "name")}
              className="h-8 rounded-xl border border-black/10 bg-white px-2.5 text-xs font-semibold outline-none focus:border-[#173f2b]"
            >
              <option value="updated">Sort: Recently updated</option>
              <option value="priority">Sort: Priority</option>
              <option value="due">Sort: Due date</option>
              <option value="name">Sort: Name</option>
            </select>
            <div className="flex items-center gap-2 rounded-xl border border-black/10 bg-white px-3 py-1.5 min-w-[200px]">
              <Search size={14} className="text-[#68736b]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects…"
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-[#68736b]">
          <Loader2 className="animate-spin" size={24} />
          <span className="ml-2 text-sm font-medium">Loading workspace projects…</span>
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/15 bg-white/50 p-12 text-center text-[#68736b]">
          <FolderKanban className="mx-auto mb-3 text-black/30" size={36} />
          <h3 className="text-base font-bold text-[#17211b]">No active projects</h3>
          <p className="mt-1 text-sm">Create your first project to align tasks and launch goals.</p>
          <Button className="mt-4" onClick={openCreateModal}>
            <Plus size={16} /> Create Project
          </Button>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/15 bg-white/50 p-10 text-center text-[#68736b]">
          <p className="text-sm font-semibold text-[#17211b]">No projects match your current filter.</p>
          <Button variant="ghost" size="sm" className="mt-3" onClick={() => { setStatusFilter("all"); setSearchQuery(""); }}>
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredProjects.map((proj) => {
            const projTasks = tasks.filter((t) => t.projectId === proj.id);
            const doneTasks = projTasks.filter((t) => t.status === "done").length;
            const overdueProjTasks = projTasks.filter((t) => t.dueAt && t.status !== "done" && new Date(t.dueAt).getTime() < Date.now()).length;
            const pct = projTasks.length ? Math.round((doneTasks / projTasks.length) * 100) : 0;
            return (
              <div
                key={proj.id}
                className="flex flex-col justify-between rounded-2xl border border-black/[.08] bg-[#fffdf7] p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge className={STATUS_BADGES[proj.status].style}>
                        {STATUS_BADGES[proj.status].label}
                      </Badge>
                      {overdueProjTasks > 0 && (
                        <Badge className="bg-red-50 text-red-700 font-semibold">
                          {overdueProjTasks} overdue
                        </Badge>
                      )}
                    </div>
                    <Badge className={PRIORITY_BADGES[proj.priority].style}>
                      {PRIORITY_BADGES[proj.priority].label}
                    </Badge>
                  </div>

                  <h3 className="mt-3 text-lg font-bold text-[#17211b]">
                    <button
                      type="button"
                      onClick={() => onSelectProject?.(proj.id)}
                      className="text-left hover:text-[#173f2b] transition cursor-pointer"
                    >
                      {proj.name}
                    </button>
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#68736b]">
                    {proj.description || "No description provided."}
                  </p>

                  {projTasks.length > 0 && (
                    <div className="mt-4">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#68736b]">
                        <span>{doneTasks} / {projTasks.length} tasks done</span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-black/[.06]">
                        <div className="h-full rounded-full bg-[#173f2b] transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-black/5 flex items-center justify-between text-xs text-[#68736b]">
                  <div className="flex items-center gap-1.5">
                    <User size={14} />
                    <span>{proj.ownerName || "Teammate"}</span>
                  </div>
                  {proj.dueAt && (
                    <div className="flex items-center gap-1">
                      <CalendarDays size={14} />
                      <span>
                        {new Date(proj.dueAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    {onSelectProject && (
                      <Button variant="ghost" size="sm" onClick={() => onSelectProject(proj.id)}>
                        Board
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => openEditModal(proj)}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${proj.name}`}
                      onClick={() => setDeletingProject(proj)}
                      className="h-8 w-8 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingProject && (
        <Dialog open title="Delete project?" onClose={() => setDeletingProject(null)}>
          <p className="text-sm text-[#68736b]">
            Are you sure you want to permanently remove <strong className="text-[#17211b]">{deletingProject.name}</strong>? This action cannot be undone.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeletingProject(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button className="bg-[#b64b3e] text-white hover:bg-[#9f3f34]" onClick={() => void confirmDelete()} disabled={deleting}>
              {deleting ? <Loader2 className="animate-spin" size={16} /> : <Trash2 size={16} />} Delete Project
            </Button>
          </div>
        </Dialog>
      )}

      {/* Modal */}
      {modalOpen && (
        <Dialog
          open
          title={editingProject ? "Edit Project" : "Create New Project"}
          onClose={() => setModalOpen(false)}
        >
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label htmlFor="project-modal-name" className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">
                Project Name
              </label>
              <input
                id="project-modal-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Q4 Growth Launch"
                className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm outline-none focus:border-[#173f2b]"
              />
            </div>

            <div>
              <label htmlFor="project-modal-desc" className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">
                Description
              </label>
              <textarea
                id="project-modal-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Briefly outline goals and target outcomes…"
                className="mt-1.5 w-full rounded-xl border border-black/15 bg-white p-3 text-sm outline-none focus:border-[#173f2b]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="project-modal-status" className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">
                  Status
                </label>
                <select
                  id="project-modal-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3 text-sm outline-none focus:border-[#173f2b]"
                >
                  <option value="planned">Planned</option>
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <div>
                <label htmlFor="project-modal-priority" className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">
                  Priority
                </label>
                <select
                  id="project-modal-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3 text-sm outline-none focus:border-[#173f2b]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="project-modal-due" className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">
                Target Due Date
              </label>
              <input
                id="project-modal-due"
                type="date"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3 text-sm outline-none focus:border-[#173f2b]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className="bg-[#173f2b] text-white">
                {submitting ? (
                  <Loader2 className="animate-spin" size={16} />
                ) : editingProject ? (
                  "Save Changes"
                ) : (
                  "Create Project"
                )}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
