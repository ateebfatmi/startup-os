"use client";

import { CalendarDays, CalendarPlus, CheckCircle2, Clock, ExternalLink, FileText, Link2, Loader2, Play, Plus, Save, Search, Trash2, Video } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  addMeetingResource,
  deleteMeetingResource,
  fetchMeetingCollaboration,
  saveMeetingNotes,
  type MeetingCollaboration,
} from "./meeting-collaboration-service";
import { createMeeting, deleteMeeting, fetchMeetings, updateMeetingStatus, type Meeting } from "./operating-system-service";
import { useOfficeStore } from "@/features/virtual-office/store";

const emptyCollaboration: MeetingCollaboration = { noteId: null, notes: "", resources: [] };

function nextHalfHourLocalInput() {
  const date = new Date(Date.now() + 30 * 60_000);
  date.setMinutes(date.getMinutes() < 30 ? 30 : 0, 0, 0);
  if (date.getMinutes() === 0) date.setHours(date.getHours() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function MeetingsView({ workspaceId }: { workspaceId: string }) {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [agenda, setAgenda] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [duration, setDuration] = useState(30);
  const [saving, setSaving] = useState(false);
  const [meetingFilter, setMeetingFilter] = useState<"upcoming" | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeMeeting, setActiveMeeting] = useState<Meeting | null>(null);
  const [collaboration, setCollaboration] = useState<MeetingCollaboration>(emptyCollaboration);
  const [notes, setNotes] = useState("");
  const [resourceTitle, setResourceTitle] = useState("");
  const [resourceUrl, setResourceUrl] = useState("");
  const [resourceDescription, setResourceDescription] = useState("");
  const [collaborationLoading, setCollaborationLoading] = useState(false);
  const [collaborationSaving, setCollaborationSaving] = useState(false);
  const [collaborationNotice, setCollaborationNotice] = useState<string | null>(null);
  const [confirmDeleteMeetingId, setConfirmDeleteMeetingId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try { setMeetings(await fetchMeetings(workspaceId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load meetings"); }
    finally { setLoading(false); }
  }, [workspaceId]);

  useEffect(() => { void reload(); }, [reload]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!startsAt) return;
    setSaving(true); setError(null);
    try {
      const start = new Date(startsAt);
      if (Number.isNaN(start.getTime())) throw new Error("Choose a valid meeting start date and time.");
      await createMeeting({ workspaceId, title: title.trim(), agenda: agenda.trim(), startsAt: start.toISOString(), endsAt: new Date(start.getTime() + duration * 60_000).toISOString(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      setScheduleOpen(false); setTitle(""); setAgenda(""); setStartsAt(""); await reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not schedule meeting"); }
    finally { setSaving(false); }
  };

  const openCollaboration = async (meeting: Meeting) => {
    setActiveMeeting(meeting); setCollaborationLoading(true); setCollaborationNotice(null); setError(null);
    try {
      const value = await fetchMeetingCollaboration(workspaceId, meeting.id);
      setCollaboration(value); setNotes(value.notes);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load meeting workspace"); }
    finally { setCollaborationLoading(false); }
  };

  const reloadCollaboration = async () => {
    if (!activeMeeting) return;
    const value = await fetchMeetingCollaboration(workspaceId, activeMeeting.id);
    setCollaboration(value); setNotes(value.notes);
  };

  const saveNotes = async () => {
    if (!activeMeeting) return;
    setCollaborationSaving(true); setError(null); setCollaborationNotice(null);
    try {
      await saveMeetingNotes({ workspaceId, meetingId: activeMeeting.id, notes });
      await reloadCollaboration(); setCollaborationNotice("Meeting notes saved");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save meeting notes"); }
    finally { setCollaborationSaving(false); }
  };

  const addResource = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeMeeting) return;
    setCollaborationSaving(true); setError(null); setCollaborationNotice(null);
    try {
      await addMeetingResource({ workspaceId, meetingId: activeMeeting.id, title: resourceTitle, url: resourceUrl, description: resourceDescription });
      setResourceTitle(""); setResourceUrl(""); setResourceDescription("");
      await reloadCollaboration(); setCollaborationNotice("Resource linked");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not link resource"); }
    finally { setCollaborationSaving(false); }
  };

  const handleDeleteMeeting = async (meetingId: string) => {
    setError(null);
    try {
      await deleteMeeting(workspaceId, meetingId);
      setConfirmDeleteMeetingId(null);
      if (activeMeeting?.id === meetingId) {
        setActiveMeeting(null);
        setCollaborationNotice(null);
      }
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove meeting");
    }
  };

  const removeResource = async (resourceId: string) => {
    if (!activeMeeting) return;
    setCollaborationSaving(true); setError(null);
    try { await deleteMeetingResource(workspaceId, activeMeeting.id, resourceId); await reloadCollaboration(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not remove resource"); }
    finally { setCollaborationSaving(false); }
  };

  const visibleMeetings = meetings.filter((m) => {
    if (meetingFilter === "upcoming" && new Date(m.endsAt).getTime() < Date.now()) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return m.title.toLowerCase().includes(q) || (m.agenda || "").toLowerCase().includes(q);
    }
    return true;
  });

  const openScheduleModal = () => {
    setStartsAt((prev) => prev || nextHalfHourLocalInput());
    setScheduleOpen(true);
  };

  const changeMeetingStatus = async (meeting: Meeting, nextStatus: Meeting["status"]) => {
    setError(null);
    try {
      await updateMeetingStatus(workspaceId, meeting.id, nextStatus);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update meeting status");
    }
  };

  const downloadIcs = (meeting: Meeting) => {
    const formatUtc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
    const escapeText = (value: string) => value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//CrewVilla//Workspace OS//EN",
      "BEGIN:VEVENT",
      `UID:${meeting.id}@crewvilla`,
      `DTSTAMP:${formatUtc(new Date().toISOString())}`,
      `DTSTART:${formatUtc(meeting.startsAt)}`,
      `DTEND:${formatUtc(meeting.endsAt)}`,
      `SUMMARY:${escapeText(meeting.title)}`,
      `DESCRIPTION:${escapeText(meeting.agenda || "CrewVilla Virtual Office Meeting")}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${meeting.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "meeting"}.ics`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-7">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><div className="text-xs font-bold tracking-[.18em] text-[#4b7a5e]">TEAM CALENDAR</div><h2 className="mt-2 text-3xl font-bold">Meetings</h2><p className="mt-1 text-sm text-[#68736b]">Schedule decisions, capture durable notes, and keep the supporting context together.</p></div><div className="flex flex-wrap items-center gap-2"><div className="flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3 py-1.5"><Search size={14} className="text-[#68736b]" /><input aria-label="Search meetings" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search meetings…" className="w-36 bg-transparent text-xs outline-none" /></div><div className="flex rounded-xl border border-black/10 bg-white p-0.5 text-xs font-semibold"><button type="button" aria-pressed={meetingFilter === "all"} onClick={() => setMeetingFilter("all")} className={`rounded-lg px-2.5 py-1 cursor-pointer ${meetingFilter === "all" ? "bg-[#173f2b] text-[#c8f560]" : "text-[#526057]"}`}>All</button><button type="button" aria-pressed={meetingFilter === "upcoming"} onClick={() => setMeetingFilter("upcoming")} className={`rounded-lg px-2.5 py-1 cursor-pointer ${meetingFilter === "upcoming" ? "bg-[#173f2b] text-[#c8f560]" : "text-[#526057]"}`}>Upcoming</button></div><Button onClick={openScheduleModal}><Plus size={17} /> Schedule meeting</Button></div></div>
    {error && <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">{error}</div>}
    {loading ? <div className="grid place-items-center p-16"><Loader2 className="animate-spin" /></div> : visibleMeetings.length === 0 ? <div className="rounded-[24px] border border-dashed border-black/15 bg-white/50 p-12 text-center text-[#68736b]"><CalendarDays className="mx-auto mb-3 text-black/25" size={36} /><h3 className="text-base font-bold text-[#17211b]">No matching meetings</h3><p className="mt-1 text-sm">Schedule a team sync to track agendas, shared notes, and links.</p><Button className="mt-4" onClick={openScheduleModal}><Plus size={16} /> Schedule meeting</Button></div> : <div className="grid gap-4 md:grid-cols-2">{visibleMeetings.map((meeting) => <article key={meeting.id} className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5 shadow-sm transition hover:shadow-md"><div className="flex items-center justify-between"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${meeting.status === "active" ? "bg-[#c8f560] text-[#173f2b]" : meeting.status === "completed" ? "bg-black/5 text-[#526057]" : "bg-[#e5f3e7] text-[#276141]"}`}>{meeting.status === "active" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#173f2b]" />}{meeting.status}</span><div className="flex items-center gap-1.5">{meeting.status === "scheduled" && <button type="button" onClick={() => void changeMeetingStatus(meeting, "active")} title="Start meeting" className="inline-flex items-center gap-1 rounded-lg bg-[#eef6e6] px-2 py-1 text-[11px] font-bold text-[#173f2b] hover:bg-[#dff0ce] cursor-pointer"><Play size={11} /> Start</button>}{meeting.status === "active" && <button type="button" onClick={() => void changeMeetingStatus(meeting, "completed")} title="Complete meeting" className="inline-flex items-center gap-1 rounded-lg bg-[#173f2b] px-2 py-1 text-[11px] font-bold text-[#c8f560] hover:bg-[#205339] cursor-pointer"><CheckCircle2 size={11} /> End</button>}<button type="button" aria-label={`Export ${meeting.title} to calendar`} title="Add to calendar (.ics)" onClick={() => downloadIcs(meeting)} className="grid h-7 w-7 place-items-center rounded-lg text-[#4b7a5e] hover:bg-black/5 cursor-pointer"><CalendarPlus size={14} /></button>{confirmDeleteMeetingId === meeting.id ? (<><button type="button" onClick={() => setConfirmDeleteMeetingId(null)} className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[#68736b] hover:bg-black/5 cursor-pointer">Cancel</button><button type="button" onClick={() => void handleDeleteMeeting(meeting.id)} className="rounded-lg bg-[#b64b3e] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#9f3f34] cursor-pointer">Delete</button></>) : (<button type="button" aria-label={`Delete meeting ${meeting.title}`} onClick={() => setConfirmDeleteMeetingId(meeting.id)} className="grid h-7 w-7 place-items-center rounded-lg text-[#8b4a43] hover:bg-red-50 cursor-pointer"><Trash2 size={14} /></button>)}<Video size={18} className="text-[#4b7a5e]" /></div></div><h3 className="mt-4 text-lg font-bold">{meeting.title}</h3><p className="mt-2 min-h-10 text-sm leading-6 text-[#68736b]">{meeting.agenda || "No agenda yet."}</p><div className="mt-4 flex flex-wrap gap-3 text-xs text-[#526057]"><span className="flex items-center gap-1.5"><CalendarDays size={14} /> {new Date(meeting.startsAt).toLocaleDateString()}</span><span className="flex items-center gap-1.5"><Clock size={14} /> {new Date(meeting.startsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></div><div className="mt-4 flex gap-2"><Button variant="outline" className="flex-1" onClick={() => void openCollaboration(meeting)}><FileText size={16} /> Notes & resources</Button><Button className="shrink-0" onClick={() => useOfficeStore.getState().openPanel("meeting")}><Video size={16} /> Huddle</Button></div></article>)}</div>}

    <Dialog open={scheduleOpen} title="Schedule a meeting" onClose={() => setScheduleOpen(false)}><form className="space-y-4" onSubmit={submit}><Field label="Title"><input required value={title} onChange={(event) => setTitle(event.target.value)} className="input" placeholder="Weekly product pulse" /></Field><Field label="Agenda"><textarea value={agenda} onChange={(event) => setAgenda(event.target.value)} className="min-h-24 w-full rounded-xl border border-black/10 p-3 outline-none" /></Field><div className="grid gap-3 sm:grid-cols-2"><Field label="Starts"><input required type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} className="input" /></Field><Field label="Duration"><select value={duration} onChange={(event) => setDuration(Number(event.target.value))} className="input"><option value={15}>15 minutes</option><option value={30}>30 minutes</option><option value={45}>45 minutes</option><option value={60}>60 minutes</option></select></Field></div><Button type="submit" className="w-full" disabled={saving}>{saving ? <Loader2 className="animate-spin" size={17} /> : <CalendarDays size={17} />} Schedule meeting</Button></form></Dialog>

    <Dialog open={Boolean(activeMeeting)} title={activeMeeting ? `${activeMeeting.title} workspace` : "Meeting workspace"} onClose={() => { setActiveMeeting(null); setCollaborationNotice(null); }}>
      {collaborationLoading ? <div className="grid place-items-center p-14"><Loader2 className="animate-spin" /></div> : <div className="space-y-6">
        {collaborationNotice && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{collaborationNotice}</div>}
        <section><div className="mb-2 flex items-center justify-between"><div><h3 className="font-bold">Shared notes</h3><p className="text-xs text-[#68736b]">Visible and editable by workspace members.</p></div><Button size="sm" onClick={() => void saveNotes()} disabled={collaborationSaving}>{collaborationSaving ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />} Save notes</Button></div><textarea aria-label="Shared meeting notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={20000} placeholder="Decisions, action items, risks, and follow-ups…" className="min-h-44 w-full rounded-2xl border border-black/10 bg-white p-4 text-sm leading-6 outline-none focus:border-[#4b7a5e]" /><div className="mt-1 text-right text-[10px] text-[#879087]">{notes.length.toLocaleString()} / 20,000</div></section>
        <section className="border-t border-black/10 pt-5"><h3 className="flex items-center gap-2 font-bold"><Link2 size={16} /> Linked resources</h3><form className="mt-3 grid gap-2" onSubmit={addResource}><div className="grid gap-2 sm:grid-cols-2"><input aria-label="Resource title" required value={resourceTitle} onChange={(event) => setResourceTitle(event.target.value)} placeholder="Launch brief" className="input" /><input aria-label="Resource URL" required type="url" value={resourceUrl} onChange={(event) => setResourceUrl(event.target.value)} placeholder="https://…" className="input" /></div><input aria-label="Resource description" value={resourceDescription} onChange={(event) => setResourceDescription(event.target.value)} placeholder="Optional context" className="input" /><Button type="submit" variant="outline" disabled={collaborationSaving}><Plus size={15} /> Link resource</Button></form><div className="mt-4 space-y-2">{collaboration.resources.length ? collaboration.resources.map((resource) => <div key={resource.id} className="flex items-start gap-3 rounded-2xl bg-black/[.035] p-3"><a href={resource.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1"><div className="flex items-center gap-1.5 text-sm font-semibold text-[#245a3d]">{resource.title}<ExternalLink size={13} /></div>{resource.description && <div className="mt-1 text-xs text-[#68736b]">{resource.description}</div>}<div className="mt-1 truncate text-[10px] text-[#879087]">{resource.url}</div></a><button type="button" aria-label={`Remove ${resource.title}`} onClick={() => void removeResource(resource.id)} disabled={collaborationSaving} className="grid h-8 w-8 place-items-center rounded-lg text-[#8b4a43] hover:bg-red-50"><Trash2 size={15} /></button></div>) : <div className="rounded-2xl border border-dashed border-black/10 p-5 text-center text-xs text-[#879087]">No resources linked yet.</div>}</div></section>
      </div>}
    </Dialog>
  </div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm font-semibold">{label}<div className="mt-2">{children}</div></label>;
}
