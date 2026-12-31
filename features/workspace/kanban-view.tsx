"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CalendarDays,
  Check,
  Filter,
  GripVertical,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { initialsFor } from "@/features/auth/auth-utils";
import { playChime, playSlideClick } from "@/features/virtual-office/audio";
import { useWorkspaceRecords } from "./workspace-data-provider";
import type { TaskComment, TaskDbStatus, TaskItem, TaskPriority } from "./project-types";
import {
  createTask,
  createTaskComment,
  deleteTask,
  deleteTaskComment,
  fetchTaskComments,
  updateTask,
} from "./project-service";
import { fetchWorkspaceMembers } from "./member-service";
import type { WorkspaceMember } from "./invitations";
import { hasSupabaseConfig } from "@/lib/supabase/client";
import { isLocalWorkspaceId } from "./workspace-service";

const COLUMN_CONFIG: { id: TaskDbStatus; title: string; style: string }[] = [
  { id: "todo", title: "Todo", style: "border-gray-200" },
  { id: "in_progress", title: "In progress", style: "border-blue-200" },
  { id: "in_review", title: "In review", style: "border-amber-200" },
  { id: "done", title: "Done", style: "border-emerald-200" },
];

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  urgent: "bg-red-100 text-red-800 font-bold",
  high: "bg-[#ffe0d1] text-[#8a3d24] font-semibold",
  medium: "bg-black/5 text-[#4a5568]",
  low: "bg-gray-100 text-gray-600",
};

type ChecklistItem = { text: string; done: boolean };

function parseTaskChecklist(description: string): { bodyText: string; items: ChecklistItem[] } {
  const lines = (description || "").split("\n");
  const bodyLines: string[] = [];
  const items: ChecklistItem[] = [];
  for (const line of lines) {
    const match = line.match(/^\s*-\s+\[([ xX])\]\s+(.+)$/);
    if (match) {
      items.push({ done: match[1].toLowerCase() === "x", text: match[2].trim() });
    } else {
      bodyLines.push(line);
    }
  }
  return { bodyText: bodyLines.join("\n").trim(), items };
}

function serializeTaskChecklist(bodyText: string, items: ChecklistItem[]): string {
  const checklistLines = items.map((item) => `- [${item.done ? "x" : " "}] ${item.text}`);
  return [bodyText.trim(), checklistLines.join("\n")].filter(Boolean).join("\n\n");
}

export function KanbanView({
  initialProjectId,
}: {
  initialProjectId?: string | null;
}) {
  const { workspaceId, tasks, projects, loading, error: recordsError, reload } = useWorkspaceRecords();
  const [members, setMembers] = useState<WorkspaceMember[]>([]);

  const [error, setError] = useState<string | null>(null);

  // Filters
  const [layoutMode, setLayoutMode] = useState<"board" | "list">("board");
  const [selectedProject, setSelectedProject] = useState<string>(initialProjectId || "all");
  const [selectedAssignee, setSelectedAssignee] = useState<string>("all");
  const [selectedPriority, setSelectedPriority] = useState<string>("all");
  const [onlyOverdue, setOnlyOverdue] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Drag and drop states
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumnId, setDragOverColumnId] = useState<TaskDbStatus | null>(null);

  // Create Task Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newStatus, setNewStatus] = useState<TaskDbStatus>("todo");
  const [newProjectId, setNewProjectId] = useState<string>("");
  const [newPriority, setNewPriority] = useState<TaskPriority>("medium");
  const [newAssigneeId, setNewAssigneeId] = useState<string>("");
  const [newDueAt, setNewDueAt] = useState("");
  const [creating, setCreating] = useState(false);

  // Task Detail Modal
  const [activeTask, setActiveTask] = useState<TaskItem | null>(null);
  const [editingDetails, setEditingDetails] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingDetails, setSavingDetails] = useState(false);
  const [newSubtask, setNewSubtask] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentBody, setCommentBody] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const activeTaskIdRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchWorkspaceMembers(workspaceId).then((members) => { if (active) setMembers(members); })
      .catch((error) => { if (active) setError(error instanceof Error ? error.message : "Could not load members"); });
    return () => { active = false; };
  }, [workspaceId]);

  const loadComments = async (taskId: string) => {
    setLoadingComments(true);
    try {
      const data = await fetchTaskComments(workspaceId, taskId);
      if (activeTaskIdRef.current === taskId) {
        setComments(data);
      }
    } catch (cause) {
      if (activeTaskIdRef.current === taskId) {
        setError(cause instanceof Error ? cause.message : "Could not load comments");
      }
    } finally {
      if (activeTaskIdRef.current === taskId) {
        setLoadingComments(false);
      }
    }
  };

  const updateChecklist = async (task: TaskItem, nextItems: ChecklistItem[]) => {
    const { bodyText } = parseTaskChecklist(task.description);
    const nextDescription = serializeTaskChecklist(bodyText, nextItems);
    setActiveTask((prev) => (prev && prev.id === task.id ? { ...prev, description: nextDescription } : prev));
    try {
      await updateTask({ workspaceId, taskId: task.id, description: nextDescription });
      await reload();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update checklist");
      await reload();
    }
  };

  const openTaskDetail = (task: TaskItem) => {
    activeTaskIdRef.current = task.id;
    setComments([]);
    setActiveTask(task);
    setEditingDetails(false);
    setEditTitle(task.title);
    setEditDescription(task.description);
    setConfirmDelete(false);
    void loadComments(task.id);
  };

  const saveTaskDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask || !editTitle.trim()) return;
    setSavingDetails(true);
    try {
      await updateTask({
        workspaceId,
        taskId: activeTask.id,
        title: editTitle.trim(),
        description: editDescription.trim(),
      });
      setActiveTask((prev) => (prev ? { ...prev, title: editTitle.trim(), description: editDescription.trim() } : null));
      setEditingDetails(false);
      await reload();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save task details");
    } finally {
      setSavingDetails(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      await createTask({
        workspaceId,
        projectId: newProjectId || null,
        title: newTitle.trim(),
        description: newDescription.trim(),
        status: newStatus,
        priority: newPriority,
        assigneeId: newAssigneeId || null,
        dueAt: newDueAt ? new Date(newDueAt).toISOString() : null,
      });
      setNewTitle("");
      setNewDescription("");
      setNewPriority("medium");
      setNewAssigneeId("");
      setNewDueAt("");
      setCreateModalOpen(false);
      await reload();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create task";
      setError(msg);
    } finally {
      setCreating(false);
    }
  };

  const handleMoveTask = async (taskId: string, nextStatus: TaskDbStatus) => {
    try {
      await updateTask({
        workspaceId,
        taskId,
        status: nextStatus,
      });
      await reload();
      if (activeTask && activeTask.id === taskId) {
        setActiveTask((prev) => (prev ? { ...prev, status: nextStatus } : null));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to move task";
      setError(msg);
      await reload();
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await deleteTask(workspaceId, taskId);
      setConfirmDelete(false);
      setActiveTask(null);
      await reload();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete task";
      setError(msg);
    }
  };

  const handleUpdateTaskFields = async (
    taskId: string,
    patch: { priority?: TaskPriority; assigneeId?: string | null; dueAt?: string | null }
  ) => {
    try {
      await updateTask({ workspaceId, taskId, ...patch });
      await reload();
      const memberName = patch.assigneeId ? members.find((m) => m.userId === patch.assigneeId)?.displayName || "Teammate" : null;
      setActiveTask((prev) =>
        prev && prev.id === taskId
          ? {
              ...prev,
              priority: patch.priority ?? prev.priority,
              assigneeId: patch.assigneeId !== undefined ? patch.assigneeId : prev.assigneeId,
              assigneeName: patch.assigneeId !== undefined ? memberName : prev.assigneeName,
              dueAt: patch.dueAt !== undefined ? patch.dueAt : prev.dueAt,
            }
          : prev
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update task");
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim() || !activeTask) return;
    setPostingComment(true);
    try {
      const newComment = await createTaskComment({
        workspaceId,
        taskId: activeTask.id,
        body: commentBody.trim(),
      });
      setComments((prev) => [...prev, newComment]);
      setCommentBody("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to post comment";
      setError(msg);
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteTaskComment(workspaceId, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete comment";
      setError(msg);
    }
  };

  // Filter tasks
  const nowMs = Date.now();
  const overdueCount = tasks.filter(
    (t) => t.dueAt && t.status !== "done" && new Date(t.dueAt).getTime() < nowMs
  ).length;

  const filteredTasks = tasks.filter((t) => {
    if (selectedProject !== "all" && t.projectId !== selectedProject) return false;
    if (selectedAssignee !== "all" && t.assigneeId !== selectedAssignee) return false;
    if (selectedPriority !== "all" && t.priority !== selectedPriority) return false;
    if (onlyOverdue && (!t.dueAt || t.status === "done" || new Date(t.dueAt).getTime() >= nowMs)) return false;
    if (searchQuery.trim() && !t.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-7">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <Badge className="bg-[#e0edbe] text-[#39571c]">TASK KANBAN</Badge>
            {(!hasSupabaseConfig || isLocalWorkspaceId(workspaceId)) && (
              <Badge className="bg-[#ffeedd] text-[#a84b17]">Local Demo Data</Badge>
            )}
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-[#17211b]">Launch Board</h2>
          <p className="mt-1 text-sm text-[#68736b]">
            Database-backed workflow board with task comments, assignments, deadlines, and priorities.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-black/10 bg-white p-0.5 text-xs font-semibold">
            <button
              type="button"
              aria-pressed={layoutMode === "board"}
              onClick={() => setLayoutMode("board")}
              className={`rounded-lg px-2.5 py-1 cursor-pointer ${layoutMode === "board" ? "bg-[#173f2b] text-[#c8f560]" : "text-[#526057]"}`}
            >
              Board
            </button>
            <button
              type="button"
              aria-pressed={layoutMode === "list"}
              onClick={() => setLayoutMode("list")}
              className={`rounded-lg px-2.5 py-1 cursor-pointer ${layoutMode === "list" ? "bg-[#173f2b] text-[#c8f560]" : "text-[#526057]"}`}
            >
              List
            </button>
          </div>
          <Button variant="outline" size="sm" onClick={() => { setError(null); void reload(); }} disabled={loading}>
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
          <Button onClick={() => { setNewStatus("todo"); setNewProjectId(selectedProject !== "all" ? selectedProject : ""); setCreateModalOpen(true); }}>
            <Plus size={17} /> Add Task
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-black/[.08] bg-[#fffdf7] p-3 text-xs shadow-sm">
        <div className="flex items-center gap-1.5 font-bold text-[#68736b]">
          <Filter size={15} /> Filter:
        </div>

        {/* Project Filter */}
        <select
          value={selectedProject}
          onChange={(e) => setSelectedProject(e.target.value)}
          className="h-9 rounded-xl border border-black/15 bg-white px-2.5 outline-none focus:border-[#173f2b]"
          aria-label="Filter by project"
        >
          <option value="all">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        {/* Assignee Filter */}
        <select
          value={selectedAssignee}
          onChange={(e) => setSelectedAssignee(e.target.value)}
          className="h-9 rounded-xl border border-black/15 bg-white px-2.5 outline-none focus:border-[#173f2b]"
          aria-label="Filter by assignee"
        >
          <option value="all">All Teammates</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.displayName}
            </option>
          ))}
        </select>

        {/* Priority Filter */}
        <select
          value={selectedPriority}
          onChange={(e) => setSelectedPriority(e.target.value)}
          className="h-9 rounded-xl border border-black/15 bg-white px-2.5 outline-none focus:border-[#173f2b]"
          aria-label="Filter by priority"
        >
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        {/* Overdue Toggle */}
        <button
          type="button"
          onClick={() => setOnlyOverdue((v) => !v)}
          className={`h-9 rounded-xl border px-3 text-xs font-semibold transition cursor-pointer ${
            onlyOverdue
              ? "border-red-300 bg-red-50 text-red-800"
              : "border-black/15 bg-white text-[#526057] hover:bg-black/5"
          }`}
        >
          Overdue{overdueCount > 0 ? ` (${overdueCount})` : ""}
        </button>

        {/* Search & Reset */}
        <div className="ml-auto flex items-center gap-2">
          {(selectedProject !== "all" || selectedAssignee !== "all" || selectedPriority !== "all" || onlyOverdue || searchQuery.trim() !== "") && (
            <button
              type="button"
              onClick={() => {
                setSelectedProject("all");
                setSelectedAssignee("all");
                setSelectedPriority("all");
                setOnlyOverdue(false);
                setSearchQuery("");
              }}
              className="rounded-xl bg-black/5 px-2.5 py-1.5 text-[11px] font-bold text-[#17211b] hover:bg-black/10 transition cursor-pointer"
            >
              Clear
            </button>
          )}
          <div className="flex items-center gap-2 rounded-xl border border-black/15 bg-white px-2.5 py-1 min-w-[200px]">
            <Search size={14} className="text-[#68736b]" />
            <input
              aria-label="Search tasks"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks…"
              className="w-full bg-transparent outline-none text-xs"
            />
          </div>
        </div>
      </div>

      {/* Error alert */}
      {(error || recordsError) && (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <div className="flex items-center gap-2">
            <AlertCircle size={18} />
            <span>{error || recordsError}</span>
          </div>
          <button type="button" aria-label="Dismiss error" onClick={() => setError(null)}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* Kanban Board / List View */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-[#68736b]">
          <Loader2 className="animate-spin" size={24} />
          <span className="ml-2 text-sm font-medium">Loading workspace tasks…</span>
        </div>
      ) : layoutMode === "list" ? (
        <div className="overflow-hidden rounded-[24px] border border-black/[.08] bg-[#fffdf7] shadow-sm">
          {filteredTasks.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#68736b]">No tasks match your current filters.</div>
          ) : (
            <div className="divide-y divide-black/[.06]">
              {filteredTasks.map((t) => {
                const isOverdue = t.dueAt && t.status !== "done" && new Date(t.dueAt).getTime() < nowMs;
                return (
                  <div
                    key={t.id}
                    onClick={() => openTaskDetail(t)}
                    className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm transition hover:bg-black/[.02] cursor-pointer"
                  >
                    <Badge className={`text-[10px] shrink-0 ${PRIORITY_STYLES[t.priority]}`}>{t.priority}</Badge>
                    <div className="min-w-48 flex-1">
                      <div className="font-semibold text-[#17211b]">{t.title}</div>
                      <div className="mt-0.5 text-xs text-[#68736b]">{t.projectName || "General"} · {t.assigneeName || "Unassigned"}</div>
                    </div>
                    {t.dueAt && (
                      <span className={`text-xs ${isOverdue ? "font-bold text-red-700" : "text-[#68736b]"}`}>
                        {new Date(t.dueAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                        {isOverdue ? " · Overdue" : ""}
                      </span>
                    )}
                    <select
                      value={t.status}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => void handleMoveTask(t.id, e.target.value as TaskDbStatus)}
                      className="rounded-lg border border-black/15 bg-white px-2 py-1 text-xs font-semibold outline-none"
                      aria-label={`Change status for ${t.title}`}
                    >
                      <option value="todo">Todo</option>
                      <option value="in_progress">In progress</option>
                      <option value="in_review">In review</option>
                      <option value="done">Done</option>
                    </select>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {COLUMN_CONFIG.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            const isColumnHovered = dragOverColumnId === col.id;
            return (
              <section
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverColumnId !== col.id) {
                    setDragOverColumnId(col.id);
                  }
                }}
                onDragEnter={(e) => {
                  e.preventDefault();
                  setDragOverColumnId(col.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDragOverColumnId((current) => (current === col.id ? null : current));
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const taskId = e.dataTransfer.getData("text/plain") || draggedTaskId;
                  if (taskId) {
                    const task = tasks.find((item) => item.id === taskId);
                    if (task && task.status !== col.id) {
                      void handleMoveTask(taskId, col.id);
                      playChime();
                    }
                  }
                  setDraggedTaskId(null);
                  setDragOverColumnId(null);
                }}
                className={`flex min-h-[440px] flex-col rounded-[22px] p-3 transition-all duration-150 ${
                  isColumnHovered
                    ? "bg-[#173f2b]/[0.08] ring-2 ring-[#173f2b] shadow-inner"
                    : "bg-black/[.035]"
                }`}
              >
                <div className="mb-3 flex items-center justify-between px-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[#17211b]">{col.title}</h3>
                    <span className="rounded-full bg-black/10 px-2 py-0.5 text-xs font-semibold text-[#68736b]">
                      {colTasks.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`New item in ${col.title}`}
                    title={`New item in ${col.title}`}
                    onClick={() => {
                      setNewStatus(col.id);
                      setCreateModalOpen(true);
                    }}
                    className="grid h-6 w-6 place-items-center rounded-lg text-[#526057] hover:bg-black/10 hover:text-[#17211b] cursor-pointer"
                  >
                    <Plus size={14} />
                  </button>
                </div>

                <div className="space-y-3 flex-1">
                  {isColumnHovered && (
                    <div className="rounded-2xl border-2 border-dashed border-[#173f2b]/40 bg-[#173f2b]/[0.06] p-3 text-center text-xs font-bold text-[#173f2b] animate-pulse">
                      Drop here to move to {col.title}
                    </div>
                  )}

                  {colTasks.length === 0 && !isColumnHovered ? (
                    <div className="rounded-xl border border-dashed border-black/10 bg-white/40 p-6 text-center text-xs text-[#68736b]">
                      No tasks
                    </div>
                  ) : (
                    colTasks.map((t) => (
                      <article
                        key={t.id}
                        tabIndex={0}
                        draggable
                        onKeyDown={(e) => {
                          if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
                            e.preventDefault();
                            openTaskDetail(t);
                          }
                        }}
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", t.id);
                          e.dataTransfer.effectAllowed = "move";
                          setDraggedTaskId(t.id);
                          playSlideClick();
                        }}
                        onDragEnd={() => {
                          setDraggedTaskId(null);
                          setDragOverColumnId(null);
                        }}
                        onClick={() => openTaskDetail(t)}
                        className={`group relative cursor-grab active:cursor-grabbing rounded-2xl border border-black/[.08] bg-[#fffdf7] p-3.5 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md ${
                          draggedTaskId === t.id
                            ? "opacity-35 scale-[0.98] ring-2 ring-[#173f2b] shadow-inner"
                            : ""
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <GripVertical
                              size={14}
                              className="text-[#68736b]/40 group-hover:text-[#173f2b] transition-colors shrink-0"
                            />
                            <Badge className="bg-black/5 text-[10px] text-[#68736b] truncate">
                              {t.projectName || "General"}
                            </Badge>
                          </div>
                          <Badge className={`text-[10px] shrink-0 ${PRIORITY_STYLES[t.priority]}`}>
                            {t.priority}
                          </Badge>
                        </div>

                        <h4 className="mt-2 text-sm font-bold text-[#17211b] line-clamp-2">
                          {t.title}
                        </h4>

                        {(() => {
                          const { bodyText, items } = parseTaskChecklist(t.description);
                          const doneSub = items.filter((i) => i.done).length;
                          return (
                            <>
                              {bodyText && (
                                <p className="mt-1 text-xs text-[#68736b] line-clamp-2">
                                  {bodyText}
                                </p>
                              )}
                              {items.length > 0 && (
                                <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-black/[.045] px-2 py-0.5 text-[10px] font-semibold text-[#315e45]">
                                  <Check size={11} /> {doneSub}/{items.length} subtasks
                                </div>
                              )}
                            </>
                          );
                        })()}

                        <div className="mt-4 flex items-center justify-between border-t border-black/5 pt-2 text-[11px] text-[#68736b]">
                          <div className="flex items-center gap-1">
                            <User size={13} />
                            <span>{t.assigneeName || "Unassigned"}</span>
                          </div>

                          <div className="flex items-center gap-2">
                            {t.dueAt && (() => {
                              const isOverdue = t.status !== "done" && new Date(t.dueAt).getTime() < Date.now();
                              return (
                              <div className={`flex items-center gap-1 ${isOverdue ? "font-bold text-red-700" : ""}`}>
                                <CalendarDays size={13} />
                                <span>
                                  {new Date(t.dueAt).toLocaleDateString(undefined, {
                                    month: "short",
                                    day: "numeric",
                                  })}
                                  {isOverdue ? " · Overdue" : ""}
                                </span>
                              </div>
                              );
                            })()}

                            {/* Status Quick Changer */}
                            <select
                              value={t.status}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                void handleMoveTask(t.id, e.target.value as TaskDbStatus)
                              }
                              className="rounded-lg border border-black/15 bg-white px-1.5 py-0.5 text-[10px] outline-none"
                              aria-label={`Change status for ${t.title}`}
                            >
                              <option value="todo">Todo</option>
                              <option value="in_progress">In progress</option>
                              <option value="in_review">In review</option>
                              <option value="done">Done</option>
                            </select>
                          </div>
                        </div>
                      </article>
                    ))
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNewStatus(col.id);
                    if (selectedProject !== "all") setNewProjectId(selectedProject);
                    setCreateModalOpen(true);
                  }}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-black/10 py-2 text-xs font-semibold text-[#526057] transition hover:border-[#173f2b]/30 hover:bg-white hover:text-[#173f2b] cursor-pointer"
                >
                  <Plus size={13} /> Add to {col.title}
                </button>
              </section>
            );
          })}
        </div>
      )}

      {/* Create Task Modal */}
      {createModalOpen && (
        <Dialog open title="Add New Task" onClose={() => setCreateModalOpen(false)}>
          <form onSubmit={(e) => void handleCreateTask(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">
                Task Title
              </label>
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Implement WebRTC signaling candidate buffer"
                className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm outline-none focus:border-[#173f2b]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">
                Description
              </label>
              <textarea
                rows={3}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Details, requirements, or acceptance criteria…"
                className="mt-1.5 w-full rounded-xl border border-black/15 bg-white p-3 text-sm outline-none focus:border-[#173f2b]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">
                  Project
                </label>
                <select
                  value={newProjectId}
                  onChange={(e) => setNewProjectId(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3 text-sm outline-none focus:border-[#173f2b]"
                >
                  <option value="">No Project (General)</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">
                  Priority
                </label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3 text-sm outline-none focus:border-[#173f2b]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">
                  Assignee
                </label>
                <select
                  value={newAssigneeId}
                  onChange={(e) => setNewAssigneeId(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3 text-sm outline-none focus:border-[#173f2b]"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">
                  Due Date
                </label>
                <input
                  type="date"
                  value={newDueAt}
                  onChange={(e) => setNewDueAt(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3 text-sm outline-none focus:border-[#173f2b]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">
                Column
              </label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as TaskDbStatus)}
                className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3 text-sm outline-none focus:border-[#173f2b]"
              >
                {COLUMN_CONFIG.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <Button type="button" variant="outline" onClick={() => setCreateModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating} className="bg-[#173f2b] text-white">
                {creating ? <Loader2 className="animate-spin" size={16} /> : "Create Task"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {/* Task Detail & Comments Modal */}
      {activeTask && (
        <Dialog open title={activeTask.title} onClose={() => setActiveTask(null)}>
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge className="bg-black/5 text-[#68736b]">
                {activeTask.projectName || "General"}
              </Badge>
              <Badge className={PRIORITY_STYLES[activeTask.priority]}>
                Priority: {activeTask.priority}
              </Badge>
              <span className="ml-auto text-[#68736b]">
                Assigned to: <strong>{activeTask.assigneeName || "Unassigned"}</strong>
              </span>
              {!editingDetails && (
                <button
                  type="button"
                  onClick={() => {
                    setEditTitle(activeTask.title);
                    setEditDescription(activeTask.description);
                    setEditingDetails(true);
                  }}
                  className="rounded-lg border border-black/10 px-2 py-0.5 text-[11px] font-semibold text-[#173f2b] hover:bg-black/5 cursor-pointer"
                >
                  Edit details
                </button>
              )}
            </div>

            {editingDetails ? (
              <form onSubmit={(e) => void saveTaskDetails(e)} className="space-y-3 rounded-2xl border border-black/10 bg-[#faf8f2] p-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#68736b]">Title</label>
                  <input
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm font-semibold outline-none focus:border-[#173f2b]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#68736b]">Description</label>
                  <textarea
                    rows={3}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="Add task details or acceptance criteria…"
                    className="mt-1 w-full rounded-xl border border-black/15 bg-white p-2.5 text-xs leading-5 outline-none focus:border-[#173f2b]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setEditingDetails(false)}>Cancel</Button>
                  <Button type="submit" size="sm" disabled={savingDetails || !editTitle.trim()}>
                    {savingDetails ? <Loader2 className="animate-spin" size={14} /> : "Save"}
                  </Button>
                </div>
              </form>
            ) : (
              activeTask.description && parseTaskChecklist(activeTask.description).bodyText && (
                <p className="rounded-xl bg-[#f4f1e8] p-3.5 text-xs leading-6 text-[#17211b]">
                  {parseTaskChecklist(activeTask.description).bodyText}
                </p>
              )
            )}

            {/* Subtasks / Checklist */}
            {!editingDetails && (() => {
              const { items } = parseTaskChecklist(activeTask.description);
              const doneSub = items.filter((i) => i.done).length;
              return (
                <div className="rounded-2xl border border-black/10 bg-white p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#68736b]">
                      Subtasks {items.length > 0 ? `(${doneSub}/${items.length})` : ""}
                    </span>
                    {items.length > 0 && (
                      <span className="text-[11px] font-bold text-[#315e45]">
                        {Math.round((doneSub / items.length) * 100)}%
                      </span>
                    )}
                  </div>
                  {items.length > 0 && (
                    <div className="space-y-1.5">
                      {items.map((item, idx) => (
                        <div key={`${idx}-${item.text}`} className="flex items-center gap-2 rounded-xl bg-black/[.025] px-2.5 py-1.5 text-xs">
                          <input
                            type="checkbox"
                            checked={item.done}
                            onChange={() => {
                              const next = items.map((it, i) => (i === idx ? { ...it, done: !it.done } : it));
                              void updateChecklist(activeTask, next);
                            }}
                            className="h-3.5 w-3.5 accent-[#173f2b] cursor-pointer"
                          />
                          <span className={`flex-1 ${item.done ? "line-through text-[#68736b]" : "text-[#17211b]"}`}>
                            {item.text}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove subtask ${item.text}`}
                            onClick={() => void updateChecklist(activeTask, items.filter((_, i) => i !== idx))}
                            className="text-[#8b4a43] hover:text-red-700 cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = newSubtask.trim();
                      if (!clean) return;
                      setNewSubtask("");
                      void updateChecklist(activeTask, [...items, { text: clean, done: false }]);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={newSubtask}
                      onChange={(e) => setNewSubtask(e.target.value)}
                      placeholder="Add a subtask…"
                      className="h-8 flex-1 rounded-xl border border-black/10 bg-[#faf8f2] px-2.5 text-xs outline-none focus:border-[#173f2b]"
                    />
                    <Button type="submit" size="sm" variant="outline" disabled={!newSubtask.trim()}>
                      <Plus size={13} /> Add
                    </Button>
                  </form>
                </div>
              );
            })()}

            {/* Task Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-black/10 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#68736b]">Status:</span>
                  <select
                    value={activeTask.status}
                    onChange={(e) =>
                      void handleMoveTask(activeTask.id, e.target.value as TaskDbStatus)
                    }
                    className="rounded-lg border border-black/15 bg-white px-2 py-1 outline-none font-semibold"
                  >
                    <option value="todo">Todo</option>
                    <option value="in_progress">In progress</option>
                    <option value="in_review">In review</option>
                    <option value="done">Done</option>
                  </select>
                </label>

                <label className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#68736b]">Priority:</span>
                  <select
                    value={activeTask.priority}
                    onChange={(e) =>
                      void handleUpdateTaskFields(activeTask.id, { priority: e.target.value as TaskPriority })
                    }
                    className="rounded-lg border border-black/15 bg-white px-2 py-1 outline-none font-semibold"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>

                <label className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#68736b]">Owner:</span>
                  <select
                    value={activeTask.assigneeId || ""}
                    onChange={(e) =>
                      void handleUpdateTaskFields(activeTask.id, { assigneeId: e.target.value || null })
                    }
                    className="rounded-lg border border-black/15 bg-white px-2 py-1 outline-none font-semibold"
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.displayName}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#68736b]">Due:</span>
                  <input
                    type="date"
                    aria-label="Due date"
                    value={activeTask.dueAt ? activeTask.dueAt.slice(0, 10) : ""}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (!raw) {
                        void handleUpdateTaskFields(activeTask.id, { dueAt: null });
                        return;
                      }
                      const parsed = new Date(raw);
                      if (!Number.isNaN(parsed.getTime())) {
                        void handleUpdateTaskFields(activeTask.id, { dueAt: parsed.toISOString() });
                      }
                    }}
                    className="rounded-lg border border-black/15 bg-white px-2 py-1 outline-none font-semibold"
                  />
                </label>
              </div>

              {confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleDeleteTask(activeTask.id)}
                    className="bg-[#b64b3e] text-white hover:bg-[#9f3f34]"
                  >
                    Confirm delete
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDelete(true)}
                  className="text-red-600 hover:bg-red-50"
                >
                  <Trash2 size={15} /> Delete Task
                </Button>
              )}
            </div>

            {/* Comments Section */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#17211b]">
                <MessageSquare size={16} /> Comments ({comments.length})
              </div>

              {loadingComments ? (
                <div className="py-4 text-center text-xs text-[#68736b]">
                  <Loader2 className="animate-spin" size={16} />
                </div>
              ) : comments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-black/10 bg-white/50 p-4 text-center text-xs text-[#68736b]">
                  No comments yet. Start the discussion below.
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {comments.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-black/[.06] bg-white p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-semibold text-[#17211b]">
                        <span className="flex items-center gap-1.5">
                          <span className="grid h-5 w-5 place-items-center rounded-full bg-[#efad73] text-[9px] font-bold">
                            {initialsFor(c.authorName)}
                          </span>
                          {c.authorName}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[#68736b]">
                            {new Date(c.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          <button
                            type="button"
                            aria-label="Delete comment"
                            onClick={() => void handleDeleteComment(c.id)}
                            className="rounded p-1 text-[#68736b] hover:bg-red-50 hover:text-red-600 transition cursor-pointer"
                            title="Delete comment"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                      <p className="text-[#333] leading-5">{c.body}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Add Comment Form */}
              <form onSubmit={(e) => void handleAddComment(e)} className="flex gap-2 pt-2">
                <input
                  required
                  aria-label="Add a comment"
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Add a comment…"
                  className="h-10 flex-1 rounded-xl border border-black/15 bg-white px-3 text-xs outline-none focus:border-[#173f2b]"
                />
                <Button type="submit" disabled={postingComment || !commentBody.trim()} size="sm" className="bg-[#173f2b] text-white">
                  {postingComment ? <Loader2 className="animate-spin" size={14} /> : "Comment"}
                </Button>
              </form>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
