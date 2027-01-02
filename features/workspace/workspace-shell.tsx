"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Activity, AudioLines, BarChart3, Bot, Bell, CalendarDays, CheckSquare2, ChevronDown, CircleHelp, Coffee, Command, Compass, CreditCard, DoorOpen, Eye, Files, FolderKanban, Headphones, LayoutGrid, Loader2, LogOut, Map, MapPin, Maximize2, Menu, MessageSquare, Mic, MicOff, Minimize2, MonitorUp, Moon, Music, Navigation, Palette, PanelLeftClose, PanelLeftOpen, Pause, PenTool, PhoneOff, Play, Plug, Plus, Radio, RotateCcw, Search, Smile, Sparkles, Sun, Sunset, Target, Users, Video, VideoOff, VolumeX, Wifi, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Logo } from "@/components/logo";
import { initialsFor } from "@/features/auth/auth-utils";
import { OfficeMap2D } from "@/features/virtual-office/office-map-2d";
import { SpatialChatDrawer } from "@/features/virtual-office/spatial-chat-drawer";

const OfficeCanvas = dynamic(
  () => import("@/features/virtual-office/office-canvas").then((module) => module.OfficeCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-full w-full place-items-center bg-[#0d2217] text-xs font-semibold text-white/75">
        Loading 3D virtual office…
      </div>
    ),
  }
);
import { useOfficeStore } from "@/features/virtual-office/store";
import { startScreenShare, stopScreenShare } from "@/features/virtual-office/screen-share";
import { isSfxMuted, playChime, playSlideClick, setSfxMuted } from "@/features/virtual-office/audio";
import { useMultiplayer } from "@/features/multiplayer/use-multiplayer";
import { useHuddle, type HuddleController } from "@/features/communication/use-huddle";
import type { CallParticipant } from "@/features/communication/types";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";
import { useClerk, useUser } from "@clerk/nextjs";
import { WorkspaceDataProvider, useWorkspaceRecords } from "./workspace-data-provider";
import { useWorkspaceData } from "./use-workspace-data";
import { TeamView } from "./team-view";
import { ProjectsView } from "./projects-view";
import { KanbanView } from "./kanban-view";
import { AIAssistantPanel } from "./ai-assistant-panel";
import { WhiteboardPanel } from "./whiteboard-panel";
import { ChatView } from "./chat-view";
import { SpatialOverlays } from "@/features/virtual-office/spatial-overlays";
import { AITeammateDialog } from "@/features/virtual-office/ai-teammate-dialog";
import { AvatarCustomizationDialog } from "@/features/virtual-office/avatar-customization-dialog";
import { MediaDeviceSettingsDialog } from "@/features/communication/media-device-settings-dialog";
import type { Availability } from "@/features/virtual-office/types";
import { ActivityView } from "./activity-view";
import { DocumentsView } from "./documents-view";
import { DEMO_WORKSPACE, fetchMyWorkspaces, isLocalWorkspaceId, type WorkspaceSummary } from "./workspace-service";
import { loadOfficeDesign, loadOfficeTemplate } from "./office-design-service";
import { OfficeDesignView } from "./office-design-view";
import { MeetingsView } from "./meetings-view";
import { GoalsView } from "./goals-view";
import { fetchMeetings, fetchNotifications, fetchObjectives, markNotificationRead, type Meeting, type Objective, type WorkspaceNotification } from "./operating-system-service";
import { BillingView } from "./billing-view";
import { AnalyticsView } from "./analytics-view";
import { IntegrationsView } from "./integrations-view";
import { loadOfficeObjects, updateOfficeObjectEmbedUrl } from "./office-object-service";
import { sanitizeEmbedUrl } from "@/features/virtual-office/office-object-catalog";
import { useProximityAudio, computeSpatialGain, isAtSpotlight, type ProximityAudioController } from "@/features/communication/use-proximity-audio";
import { applySpeakerDevice, MEDIA_DEVICES_CHANGED_EVENT } from "@/features/communication/audio-devices";
import { DEFAULT_OFFICE_DESIGN } from "@/features/virtual-office/office-design";
import { OFFICE_ROOMS } from "@/features/virtual-office/office-data";
import { ArcadePanel } from "@/features/virtual-office/arcade-panel";
import { OFFICE_ASSET_KEYS, OFFICE_OBJECT_CATALOG } from "@/features/virtual-office/office-object-catalog";
import { AI_TEAMMATES } from "@/features/virtual-office/ai-teammates";
import { OFFICE_BOUNDS } from "@/features/virtual-office/collision";

const nav = [
  { id: "office", label: "Office", icon: DoorOpen, group: "Workspace" },
  { id: "overview", label: "Overview", icon: LayoutGrid, group: "Workspace" },
  { id: "projects", label: "Projects", icon: FolderKanban, group: "Plan & ship" },
  { id: "tasks", label: "My tasks", icon: CheckSquare2, group: "Plan & ship" },
  { id: "goals", label: "Goals", icon: Target, group: "Plan & ship" },
  { id: "analytics", label: "Analytics", icon: BarChart3, group: "Plan & ship" },
  { id: "meetings", label: "Meetings", icon: CalendarDays, group: "Collaborate" },
  { id: "chat", label: "Messages", icon: MessageSquare, group: "Collaborate" },
  { id: "files", label: "Files", icon: Files, group: "Collaborate" },
  { id: "whiteboard", label: "Whiteboard", icon: PenTool, group: "Collaborate" },
  { id: "activity", label: "Activity", icon: Activity, group: "Collaborate" },
  { id: "design", label: "Office design", icon: Palette, group: "Manage" },
  { id: "billing", label: "Billing", icon: CreditCard, group: "Manage" },
  { id: "integrations", label: "Integrations", icon: Plug, group: "Manage" },
  { id: "team", label: "Team", icon: Users, group: "Manage" },
] as const;

const navGroups = ["Workspace", "Plan & ship", "Collaborate", "Manage"] as const;

type View = (typeof nav)[number]["id"];

type WorkspaceIdentity = { displayName: string; workspaceName: string; workspaceId: string; workspaceRole: WorkspaceSummary["role"] };

export function WorkspaceShell() {
  const router = useRouter();
  const { user: clerkUser, isLoaded: clerkLoaded } = useUser();
  const [identityReady, setIdentityReady] = useState(false);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [identity, setIdentity] = useState<WorkspaceIdentity>({ displayName: "", workspaceName: "", workspaceId: "", workspaceRole: "guest" });
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([DEMO_WORKSPACE]);
  useEffect(() => {
    if (!clerkLoaded) return;
    const localIdentity = {
      displayName: window.localStorage.getItem("crewvilla-display-name") || "Ateeb Fatmi",
      workspaceName: window.localStorage.getItem("crewvilla-workspace-name") || "Northstar Labs",
      workspaceId: window.localStorage.getItem("crewvilla-workspace-id") || DEMO_WORKSPACE.id,
      workspaceRole: "owner" as WorkspaceSummary["role"],
    };
    if (!hasSupabaseConfig) {
      let active = true;
      void fetchMyWorkspaces().then((available) => {
        if (!active) return;
        const selected = available.find((workspace) => workspace.id === localIdentity.workspaceId) || DEMO_WORKSPACE;
        setWorkspaces(available);
        setIdentity({ ...localIdentity, workspaceId: selected.id, workspaceName: selected.id === DEMO_WORKSPACE.id ? localIdentity.workspaceName : selected.name });
        setIdentityReady(true);
      });
      return () => { active = false; };
    }
    let active = true;
    void (async () => {
      const supabase = createSupabaseBrowserClient();
      let { data: { user } } = await supabase.auth.getUser();
      if (!user && clerkUser) {
        try {
          const bridgeRes = await fetch("/api/auth/supabase-bridge", { method: "POST" });
          if (bridgeRes.ok) {
            const refreshed = await supabase.auth.getUser();
            user = refreshed.data.user;
          }
        } catch {
          // Non-fatal: falls back to client-scoped session if bridge is unavailable
        }
      }
      const effectiveUser =
        user ||
        (clerkUser ? { id: clerkUser.id, email: clerkUser.primaryEmailAddress?.emailAddress } : null);

      if (!effectiveUser) { router.replace("/login"); return; }
      const profilePromise = user
        ? supabase.from("profiles").select("display_name, avatar_config").eq("id", user.id).maybeSingle()
        : Promise.resolve({ data: null, error: null });
      const [{ data: profile }, availableWorkspaces] = await Promise.all([
        profilePromise,
        fetchMyWorkspaces(),
      ]);
      const isDemoQuery = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("demo") === "true";
      if (!isDemoQuery && effectiveUser && availableWorkspaces.length === 0) {
        router.replace("/onboarding");
        return;
      }
      const selectedWorkspace = availableWorkspaces.find((workspace) => workspace.id === localIdentity.workspaceId) || availableWorkspaces[0] || DEMO_WORKSPACE;
      const nextIdentity = {
        displayName: profile?.display_name || clerkUser?.fullName || clerkUser?.primaryEmailAddress?.emailAddress?.split("@")[0] || localIdentity.displayName,
        workspaceName: selectedWorkspace?.name || localIdentity.workspaceName,
        workspaceId: selectedWorkspace?.id || localIdentity.workspaceId,
        workspaceRole: selectedWorkspace?.role || localIdentity.workspaceRole,
      };
      if (!active) return;
      setWorkspaces(availableWorkspaces.length > 0 ? availableWorkspaces : [DEMO_WORKSPACE]);
      setIdentity(nextIdentity);
      setIdentityReady(true);
      window.localStorage.setItem("crewvilla-display-name", nextIdentity.displayName);
      window.localStorage.setItem("crewvilla-workspace-name", nextIdentity.workspaceName);
      window.localStorage.setItem("crewvilla-workspace-id", nextIdentity.workspaceId);
      const avatarConfig = profile?.avatar_config as { color?: unknown } | null;
      if (typeof avatarConfig?.color === "string" && /^#[0-9a-f]{6}$/i.test(avatarConfig.color)) {
        window.localStorage.setItem("crewvilla-avatar-color", avatarConfig.color);
        const player = useOfficeStore.getState().player;
        useOfficeStore.getState().setPlayerIdentity({ id: player.id, name: nextIdentity.displayName, color: avatarConfig.color });
      }
    })().catch((error) => { if (active) setIdentityError(error instanceof Error ? error.message : "Could not load workspace"); });
    return () => { active = false; };
  }, [router, clerkLoaded, clerkUser]);
  const selectWorkspace = (workspace: WorkspaceSummary) => {
    closeWorkspacePanels();
    setIdentity((current) => ({ ...current, workspaceId: workspace.id, workspaceName: workspace.name, workspaceRole: workspace.role }));
    window.localStorage.setItem("crewvilla-workspace-id", workspace.id);
    window.localStorage.setItem("crewvilla-workspace-name", workspace.name);
    useOfficeStore.getState().clearRemotePlayers();
  };
  if (identityError) return <div role="alert" className="p-8">{identityError}</div>;
  if (!identityReady) {
    return (
      <div role="status" className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0d2217] text-[#f5f0e4] selection:bg-[#c8f560] selection:text-[#173f2b]">
        {/* Ambient background glows */}
        <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-[#1b4332] opacity-40 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-[#c8f560] opacity-15 blur-[120px]" />

        <div className="relative z-10 flex flex-col items-center text-center px-6">
          {/* Animated Brand Icon & Pulsing Rings */}
          <div className="relative mb-6 flex items-center justify-center">
            <div className="absolute h-24 w-24 rounded-3xl bg-[#c8f560]/10 animate-ping duration-1000" />
            <div className="absolute h-20 w-20 rounded-2xl bg-[#c8f560]/15 blur-sm animate-pulse" />
            <div className="relative grid h-16 w-16 place-items-center rounded-2xl bg-[#c8f560] text-[#173f2b] shadow-[0_8px_32px_rgba(200,245,96,0.3)]">
              <Command size={32} strokeWidth={2.7} />
            </div>
          </div>

          {/* Heading with subtle shimmer */}
          <h2 className="text-xl font-bold tracking-tight text-white/95">
            Entering Virtual Headquarters
          </h2>
          <p className="mt-1.5 text-xs font-medium text-white/60">
            Synchronizing spatial environment & team presence…
          </p>

          {/* Progress bar animation */}
          <div className="mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-full origin-left animate-pulse bg-gradient-to-r from-[#52aa72] to-[#c8f560]" />
          </div>

          {/* Screen reader label */}
          <span className="sr-only">Loading workspace…</span>
        </div>
      </div>
    );
  }
  return <WorkspaceDataProvider key={identity.workspaceId} workspaceId={identity.workspaceId}><WorkspaceContent identity={identity} workspaces={workspaces} selectWorkspace={selectWorkspace} /></WorkspaceDataProvider>;
}

function closeWorkspacePanels() {
  useOfficeStore.getState().closePanel();
  useOfficeStore.getState().clearRemotePlayers();
  useOfficeStore.getState().setOfficeObjects([]);
  useOfficeStore.getState().setOfficeDesign(DEFAULT_OFFICE_DESIGN);
}

function WorkspaceContent({ identity, workspaces, selectWorkspace }: { identity: WorkspaceIdentity; workspaces: WorkspaceSummary[]; selectWorkspace: (workspace: WorkspaceSummary) => void }) {
  const router = useRouter();
  const { signOut } = useClerk();
  useEffect(() => {
    const canManage = identity.workspaceRole === "owner" || identity.workspaceRole === "admin";
    const activeWorkspace = workspaces.find((w) => w.id === identity.workspaceId);
    let resolvedTeamSize = activeWorkspace?.teamSize;
    if (!resolvedTeamSize && typeof window !== "undefined") {
      try {
        const stored = Number(window.localStorage.getItem("crewvilla-team-size"));
        if (Number.isFinite(stored) && stored >= 1) resolvedTeamSize = stored;
      } catch {
        // Ignore storage access errors
      }
    }
    useOfficeStore.getState().setActiveWorkspaceId(identity.workspaceId);
    useOfficeStore.getState().setTeamSize(resolvedTeamSize ?? 8);
    useOfficeStore.getState().setCanEditLayout(canManage);
    useOfficeStore.getState().setLayoutError(null);
    let active = true;
    void Promise.all([loadOfficeDesign(identity.workspaceId), loadOfficeTemplate(identity.workspaceId), loadOfficeObjects(identity.workspaceId)]).then(([design, officeTemplate, objects]) => {
      if (active) {
        useOfficeStore.getState().setOfficeDesign(design);
        useOfficeStore.getState().setOfficeTemplate(officeTemplate);
        useOfficeStore.getState().setOfficeObjects(objects);
      }
    }).catch((error) => console.error("Could not load office design", error));
    return () => { active = false; };
  }, [identity.workspaceId, identity.workspaceRole, workspaces]);
  useEffect(() => {
    closeWorkspacePanels();
    return closeWorkspacePanels;
  }, []);
  useMultiplayer(identity.workspaceId);
  const huddle = useHuddle(identity.workspaceId, "weekly-product-pulse");
  const proximity = useProximityAudio(huddle);
  const [view, setView] = useState<View>("office");
  const [mobileNav, setMobileNav] = useState(false);
  const [rightRail, setRightRail] = useState(false);
  const [showMinimap, setShowMinimap] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [fullOfficeView, setFullOfficeView] = useState(false);
  const [avatarDialogOpen, setAvatarDialogOpen] = useState(false);
  const [deviceDialogOpen, setDeviceDialogOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedDmPeer, setSelectedDmPeer] = useState<{ id: string; name: string } | null>(null);
  const [showQuickChat, setShowQuickChat] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (fullOfficeView) setFullOfficeView(false);
        if (showQuickChat) setShowQuickChat(false);
        return;
      }
      if (view !== "office") return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["input", "textarea", "select"].includes(target.tagName.toLowerCase()))) return;
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "c") {
        setShowQuickChat((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [fullOfficeView, showQuickChat, view]);

  const nearbyAction = useOfficeStore((state) => state.nearbyAction);
  const activePanel = useOfficeStore((state) => state.activePanel);
  const openPanel = useOfficeStore((state) => state.openPanel);
  const closePanel = useOfficeStore((state) => state.closePanel);
  const viewMode = useOfficeStore((state) => state.viewMode);
  const toggleViewMode = useOfficeStore((state) => state.toggleViewMode);
  const qualityMode = useOfficeStore((state) => state.qualityMode);
  const setQualityMode = useOfficeStore((state) => state.setQualityMode);
  const data = useWorkspaceData();
  const localParticipant = Object.values(huddle.participants).find((participant) => participant.isLocal);
  const inCall = huddle.status === "connected";

  return (
    <main className="app-surface flex h-[100dvh] overflow-hidden">
      {!fullOfficeView && (
        <Sidebar
          view={view}
          setView={(nextView) => {
            if (nextView !== "chat") setSelectedDmPeer(null);
            setView(nextView);
          }}
          mobileNav={mobileNav}
          onClose={() => setMobileNav(false)}
          taskCount={data.tasks.filter((task) => task.status !== "Done").length}
          workspaceName={identity.workspaceName}
          workspaceId={identity.workspaceId}
          workspaces={workspaces}
          onSelectWorkspace={selectWorkspace}
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          onExit={async () => {
            try {
              if (hasSupabaseConfig) await createSupabaseBrowserClient().auth.signOut();
            } catch (err) {
              console.error("Supabase signOut error", err);
            }
            [
              "crewvilla-display-name",
              "crewvilla-workspace-name",
              "crewvilla-workspace-id",
              "crewvilla-workspace-type",
              "crewvilla-office-template",
              "crewvilla-avatar-color",
            ].forEach((key) => window.localStorage.removeItem(key));
            document.cookie = "__demo_session=; Max-Age=0; path=/";
            try {
              await signOut();
            } catch (err) {
              console.error("Clerk signOut error", err);
            }
            window.location.href = "/login";
          }}
        />
      )}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {!fullOfficeView && (
          <Topbar
            view={view}
            onMenu={() => setMobileNav(true)}
            onHelp={() => setHelpOpen(true)}
            displayName={identity.displayName}
            onNavigate={(nextView, projectId) => {
              if (nextView === "tasks" && projectId !== undefined) {
                setSelectedProjectId(projectId);
              } else if (nextView !== "tasks") {
                setSelectedProjectId(null);
              }
              setView(nextView);
            }}
            onOpenAvatarCustomizer={() => setAvatarDialogOpen(true)}
            onOpenDeviceSettings={() => setDeviceDialogOpen(true)}
            isSidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
          />
        )}
        <div className="relative isolate min-h-0 flex-1">
          {data.error && <div role="alert" className="absolute left-4 top-2 z-30 rounded-xl bg-red-50 p-3 text-sm text-red-800">{data.error}</div>}
          {view === "office" ? (
            <>
              <div className="absolute inset-0 z-0">
                {viewMode === "3d" ? <OfficeCanvas /> : <OfficeMap2D />}
              </div>
              <OfficeHud
                rightRail={rightRail}
                onToggleRail={() => setRightRail((value) => !value)}
                tasks={data.tasks}
                displayName={identity.displayName}
                isFullOffice={fullOfficeView}
                onToggleFullOffice={() => setFullOfficeView((v) => !v)}
                showMinimap={showMinimap}
                onToggleMinimap={() => setShowMinimap((v) => !v)}
                workspaceId={identity.workspaceId}
                onOpenDM={(peer) => {
                  setSelectedDmPeer(peer);
                  setView("chat");
                }}
              />
              <SpatialOverlays displayName={identity.displayName} />
              {huddle.status === "connected" && activePanel !== "meeting" && (
                <ProximityAudioMixer participants={Object.values(huddle.participants)} />
              )}
              {(!hasSupabaseConfig || isLocalWorkspaceId(identity.workspaceId)) && <AITeammateDialog />}
              <SpatialChatDrawer
                open={showQuickChat}
                onClose={() => setShowQuickChat(false)}
                workspaceId={identity.workspaceId}
                displayName={identity.displayName}
                onOpenFullMessages={() => {
                  setShowQuickChat(false);
                  setView("chat");
                }}
              />
              <GatherBottomDock
                huddle={huddle}
                proximity={proximity}
                displayName={identity.displayName}
                onOpenMeeting={() => openPanel("meeting")}
                rightRail={rightRail}
                onToggleRail={() => setRightRail((value) => !value)}
                showMinimap={showMinimap}
                onToggleMinimap={() => setShowMinimap((v) => !v)}
                showQuickChat={showQuickChat}
                onToggleQuickChat={() => setShowQuickChat((v) => !v)}
                onOpenAvatarCustomizer={() => setAvatarDialogOpen(true)}
                onOpenDeviceSettings={() => setDeviceDialogOpen(true)}
              />
            </>
          ) : (
            <DashboardView
              view={view}
              {...data}
              workspaceId={identity.workspaceId}
              workspaceRole={identity.workspaceRole}
              displayName={identity.displayName}
              workspaceName={identity.workspaceName}
              onNavigate={setView}
              selectedProjectId={selectedProjectId}
              onSelectProject={(projectId) => {
                setSelectedProjectId(projectId);
                setView("tasks");
              }}
              selectedDmPeer={selectedDmPeer}
            />
          )}
        </div>
      </div>
      <AvatarCustomizationDialog
        open={avatarDialogOpen}
        onClose={() => setAvatarDialogOpen(false)}
        displayName={identity.displayName}
      />
      <MediaDeviceSettingsDialog
        open={deviceDialogOpen}
        onClose={() => setDeviceDialogOpen(false)}
      />
      <FeatureDialog
        key={identity.workspaceId}
        kind={activePanel}
        onClose={closePanel}
        tasks={data.tasks}
        moveTask={data.moveTask}
        addTask={data.addTask}
        huddle={huddle}
        workspaceId={identity.workspaceId}
        workspaceName={identity.workspaceName}
        canEdit={identity.workspaceRole === "owner" || identity.workspaceRole === "admin"}
      />
      <QuickStartDialog open={helpOpen} onClose={() => setHelpOpen(false)} onNavigate={(destination) => { setView(destination); setHelpOpen(false); }} />
    </main>
  );
}

function Sidebar({ view, setView, mobileNav, onClose, taskCount, workspaceName, workspaceId, workspaces, onSelectWorkspace, onExit, isCollapsed, onToggleCollapse }: { view: View; setView: (view: View) => void; mobileNav: boolean; onClose: () => void; taskCount: number; workspaceName: string; workspaceId: string; workspaces: WorkspaceSummary[]; onSelectWorkspace: (workspace: WorkspaceSummary) => void; onExit: () => Promise<void>; isCollapsed: boolean; onToggleCollapse: () => void }) {
  const [workspaceMenu, setWorkspaceMenu] = useState(false);
  const isLocalDemo = !hasSupabaseConfig || isLocalWorkspaceId(workspaceId);
  return <>
    {mobileNav && <button type="button" className="fixed inset-0 z-30 bg-black/35 lg:hidden" aria-label="Close navigation" onClick={onClose} />}
    <aside className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-white/[.06] bg-[linear-gradient(180deg,#173f2b_0%,#102f21_100%)] p-2.5 text-[#f5f0e4] shadow-2xl transition-all lg:static lg:translate-x-0 lg:shadow-none ${mobileNav ? "translate-x-0 w-[17rem]" : "-translate-x-full lg:translate-x-0"} ${isCollapsed ? "lg:w-[4.5rem]" : "lg:w-[17rem]"}`}>
      <div className={`flex h-14 items-center ${isCollapsed ? "justify-center px-0" : "justify-between px-2"}`}>
        <button type="button" onClick={onToggleCollapse} title={isCollapsed ? "Expand sidebar (shortcut)" : "CrewVilla Workspace OS"} className="flex items-center gap-2.5 rounded-xl hover:bg-white/10 p-1.5 transition">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[13px] bg-[#c8f560] text-[#173f2b] shadow-[0_8px_24px_rgba(200,245,96,.18)]">
            <Command size={19} strokeWidth={2.7} />
          </div>
          {!isCollapsed && <div><div className="text-[15px] font-extrabold leading-none tracking-[-.02em]">CrewVilla</div><div className="mt-1 text-[9px] font-bold uppercase tracking-[.18em] text-white/35">Workspace OS</div></div>}
        </button>
        {!isCollapsed && (
          <button type="button" aria-label="Collapse sidebar" className="hidden lg:grid h-8 w-8 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white" onClick={onToggleCollapse} title="Collapse sidebar (more office area)">
            <PanelLeftClose size={16} />
          </button>
        )}
        <button type="button" aria-label="Close navigation" className="lg:hidden" onClick={onClose}><X size={20} /></button>
      </div>

      <button type="button" onClick={() => setWorkspaceMenu((value) => !value)} aria-expanded={workspaceMenu} title={workspaceName} className={`mt-3 flex items-center rounded-2xl border border-white/10 bg-white/[.07] text-left shadow-sm transition hover:border-white/15 hover:bg-white/[.1] ${isCollapsed ? "justify-center p-2" : "gap-3 p-3"}`}>
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#ff8a4c] text-sm font-bold text-[#311b13]">{initialsFor(workspaceName)}</div>
        {!isCollapsed && <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{workspaceName}</div><div className="text-xs text-white/55">{isLocalDemo ? "Local demo" : (typeof window !== "undefined" && window.localStorage.getItem("crewvilla-team-size")) ? `${window.localStorage.getItem("crewvilla-team-size")} people · Private` : "Private workspace"}</div></div>}
        {!isCollapsed && <ChevronDown size={16} className="text-white/50" />}
      </button>
      {workspaceMenu && <div className="mb-3 mt-1 rounded-2xl border border-white/10 bg-[#214d38] p-1.5 shadow-xl">{workspaces.map((workspace) => <button key={workspace.id} onClick={() => { onSelectWorkspace(workspace); setWorkspaceMenu(false); }} className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm ${workspace.id === workspaceId ? "bg-[#c8f560] text-[#173f2b]" : "text-white/75 hover:bg-white/10"}`}><span className="min-w-0 flex-1 truncate font-semibold">{workspace.name}</span><span className="text-[10px] uppercase opacity-60">{workspace.role}</span></button>)}</div>}

      <nav className="mt-3 min-h-0 flex-1 overflow-y-auto pr-0.5" aria-label="Workspace">
        {navGroups.map((group) => <div key={group} className="mb-3">
          {!isCollapsed && <div className="mb-1 px-3 text-[9px] font-extrabold uppercase tracking-[.19em] text-white/30">{group}</div>}
          {nav.filter((item) => item.group === group).map((item) => <button key={item.id} aria-current={view === item.id ? "page" : undefined} title={item.label} onClick={() => { setView(item.id); onClose(); }} className={`group relative flex h-10 w-full items-center rounded-xl text-sm font-semibold transition-all ${isCollapsed ? "justify-center px-0" : "gap-3 px-3"} ${view === item.id ? "bg-[#c8f560] text-[#173f2b] shadow-[0_8px_22px_rgba(0,0,0,.12)]" : "text-white/62 hover:bg-white/[.07] hover:text-white"}`}><item.icon size={17} strokeWidth={view === item.id ? 2.4 : 2} className="shrink-0" />{!isCollapsed && <span>{item.label}</span>}{!isCollapsed && item.id === "tasks" && taskCount > 0 && <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold ${view === item.id ? "bg-[#173f2b]/10" : "bg-white/10"}`}>{taskCount}</span>}{isCollapsed && item.id === "tasks" && taskCount > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#c8f560]" />}</button>)}
        </div>)}
      </nav>

      {!isCollapsed && (
        <div className="mt-auto rounded-2xl border border-white/[.07] bg-white/[.055] p-3">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Sparkles size={16} className="text-[#c8f560]" /> {isLocalDemo ? "Demo workspace" : "Private workspace"}</div>
          <p className="text-xs leading-5 text-white/60">{isLocalDemo ? "Explore the virtual office locally. Sign in or create a workspace to collaborate with your team." : "Your session and membership are protected by Supabase Auth and RLS."}</p>
        </div>
      )}
      <button onClick={() => void onExit()} title={hasSupabaseConfig && !isLocalDemo ? "Sign out" : "Exit demo"} className={`mt-2 flex h-11 items-center rounded-xl text-sm text-white/65 hover:bg-white/[.07] ${isCollapsed ? "justify-center px-0" : "gap-3 px-3"}`}><LogOut size={18} />{!isCollapsed && <span>{hasSupabaseConfig && !isLocalDemo ? "Sign out" : "Exit demo"}</span>}</button>
    </aside>
  </>;
}

function Topbar({ view, onMenu, onHelp, displayName, onNavigate, onOpenAvatarCustomizer, onOpenDeviceSettings, isSidebarCollapsed, onToggleSidebar }: { view: View; onMenu: () => void; onHelp: () => void; displayName: string; onNavigate: (view: View, projectId?: string | null) => void; onOpenAvatarCustomizer?: () => void; onOpenDeviceSettings?: () => void; isSidebarCollapsed: boolean; onToggleSidebar: () => void }) {
  const title = nav.find((item) => item.id === view)?.label ?? "Office";
  const teammateCount = useOfficeStore((state) => Object.keys(state.remotePlayers).length);
  const availability = useOfficeStore((state) => state.avatarStatus);
  const setAvailability = useOfficeStore((state) => state.setAvatarStatus);
  const { tasks, projects } = useWorkspaceRecords();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (event.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  const normalizedQuery = query.trim().toLowerCase();
  const matches = nav.filter((item) => item.label.toLowerCase().includes(normalizedQuery));
  const roomMatches = normalizedQuery
    ? OFFICE_ROOMS.filter((room) => room.name.toLowerCase().includes(normalizedQuery) || room.shortName.toLowerCase().includes(normalizedQuery)).slice(0, 4)
    : [];
  const taskMatches = normalizedQuery
    ? tasks.filter((task) => task.title.toLowerCase().includes(normalizedQuery) || (task.projectName || "").toLowerCase().includes(normalizedQuery)).slice(0, 4)
    : [];
  const projectMatches = normalizedQuery
    ? projects.filter((proj) => proj.name.toLowerCase().includes(normalizedQuery) || proj.description.toLowerCase().includes(normalizedQuery)).slice(0, 4)
    : [];
  const quickCommands = [
    { id: "cmd-copilot", label: "Ask AI Startup Copilot", hint: "Action", run: () => useOfficeStore.getState().openPanel("ai_assistant") },
    { id: "cmd-focus", label: "Open Focus Sprint Pod", hint: "Action", run: () => { useOfficeStore.getState().openPanel("focus"); playChime(); } },
    { id: "cmd-whiteboard", label: "Open Spatial Whiteboard", hint: "Action", run: () => { useOfficeStore.getState().openPanel("whiteboard"); playChime(); } },
    { id: "cmd-arcade", label: "Open Breakroom Arcade", hint: "Action", run: () => { onNavigate("office"); useOfficeStore.getState().openPanel("arcade"); playChime(); } },
    { id: "cmd-spotlight", label: "Walk to Town Hall Spotlight", hint: "Office", run: () => { onNavigate("office"); useOfficeStore.getState().setClickTarget({ x: -7.5, z: -2.8 }); playChime(); } },
    { id: "cmd-respawn", label: "Respawn at Reception", hint: "Office", run: () => { onNavigate("office"); useOfficeStore.getState().setClickTarget(null); useOfficeStore.getState().setIsSitting(false); useOfficeStore.getState().setPlayerTransform(0, 4.8, Math.PI); playChime(); } },
    { id: "cmd-mapmaker", label: "Toggle Office Build Mode", hint: "Action", run: () => { onNavigate("office"); useOfficeStore.getState().toggleMapmaker(); playSlideClick(); } },
    { id: "cmd-viewmode", label: "Toggle 3D / 2D Office", hint: "Action", run: () => { onNavigate("office"); useOfficeStore.getState().toggleViewMode(); } },
    { id: "cmd-quality", label: "Toggle 3D High / Eco Graphics", hint: "Action", run: () => { const state = useOfficeStore.getState(); state.setQualityMode(state.qualityMode === "high" ? "reduced" : "high"); playSlideClick(); } },
    { id: "cmd-quiet", label: "Toggle Quiet Mode (⌘U)", hint: "Action", run: () => { useOfficeStore.getState().toggleQuietMode(); playChime(); } },
    { id: "cmd-lofi", label: "Toggle Lo-Fi Ambient Radio", hint: "Action", run: () => { useOfficeStore.getState().toggleLofi(); playChime(); } },
    { id: "cmd-sfx", label: "Toggle Sound Effects (SFX)", hint: "Audio", run: () => { const next = setSfxMuted(!isSfxMuted()); if (!next) playSlideClick(); } },
    ...(onOpenAvatarCustomizer ? [{ id: "cmd-avatar", label: "Customize 3D Avatar", hint: "Action", run: onOpenAvatarCustomizer }] : []),
    ...(onOpenDeviceSettings ? [{ id: "cmd-media", label: "Audio & Video Hardware Settings", hint: "Settings", run: onOpenDeviceSettings }] : []),
  ].filter((cmd) => !normalizedQuery || cmd.label.toLowerCase().includes(normalizedQuery));

  const flatActions: Array<() => void> = [
    ...matches.map((item) => () => { onNavigate(item.id); setSearchOpen(false); setQuery(""); }),
    ...roomMatches.map((room) => () => {
      onNavigate("office");
      useOfficeStore.getState().setClickTarget(room.destination);
      playChime();
      setSearchOpen(false);
      setQuery("");
    }),
    ...taskMatches.map((task) => () => { onNavigate("tasks", task.projectId ?? null); setSearchOpen(false); setQuery(""); }),
    ...projectMatches.map((proj) => () => { onNavigate("tasks", proj.id); setSearchOpen(false); setQuery(""); }),
    ...quickCommands.map((cmd) => () => { cmd.run(); setSearchOpen(false); setQuery(""); }),
  ];

  useEffect(() => {
    setActiveIndex(0);
  }, [query, searchOpen]);

  const today = new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(new Date());
  return <header className="relative z-20 flex h-[4.5rem] shrink-0 items-center gap-3 border-b border-black/[.07] bg-[#fffdf7]/90 px-4 shadow-[0_1px_0_rgba(255,255,255,.75)] backdrop-blur-xl md:px-6">
    <button aria-label="Open navigation" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl hover:bg-black/5 lg:hidden" onClick={onMenu}><Menu size={20} /></button>
    <Button variant="ghost" size="icon" className="hidden lg:grid h-9 w-9 place-items-center rounded-xl text-[#4d5a52] hover:bg-black/5" onClick={onToggleSidebar} title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar (more office area)"}>{isSidebarCollapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}</Button>
    <div className="min-w-0"><h1 className="truncate text-base font-extrabold tracking-[-.025em]">{title}</h1><p className="hidden truncate text-[11px] font-medium text-[#7a857d] sm:block">{today} <span className="px-1 text-black/20">•</span> {teammateCount ? `${teammateCount} teammate${teammateCount === 1 ? "" : "s"} nearby` : "Ready when your team is"}</p></div>
    <button onClick={() => setSearchOpen(true)} aria-label="Search workspace" className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-black/[.08] bg-white/80 text-[#68736b] shadow-sm transition hover:border-black/15 hover:bg-white md:w-full md:max-w-xs md:justify-start md:gap-2 md:px-3"><Search size={16} /><span className="hidden flex-1 text-left text-sm font-medium md:block">Search or jump to…</span><kbd className="hidden rounded-md border border-black/[.06] bg-black/[.035] px-1.5 py-0.5 text-[10px] font-semibold md:block">⌘ K</kbd></button>
    <Button size="sm" onClick={() => useOfficeStore.getState().openPanel("ai_assistant")} className="hidden sm:flex items-center gap-1.5 bg-[#173f2b] text-[#c8f560] hover:bg-[#20573c] border-none shadow-sm"><Bot size={16} /> AI Copilot</Button>
    <Button variant="ghost" size="icon" aria-label="Help and keyboard shortcuts" onClick={onHelp}><CircleHelp size={19} /></Button>
    <NotificationMenu />
    <label className="hidden items-center gap-2 rounded-xl border border-black/10 bg-white px-2 py-1.5 text-xs font-semibold text-[#4d5a52] lg:flex"><span className={`h-2 w-2 rounded-full ${availability === "available" ? "bg-[#55ac74]" : availability === "focus" ? "bg-blue-500" : availability === "away" ? "bg-amber-500" : "bg-red-500"}`} /><select aria-label="Availability" value={availability} onChange={(event) => setAvailability(event.target.value as Availability)} className="bg-transparent outline-none"><option value="available">Available</option><option value="focus">Focusing</option><option value="do_not_disturb">Do not disturb</option><option value="away">Away</option></select></label>
    <button
      onClick={() => (onOpenAvatarCustomizer ? onOpenAvatarCustomizer() : onNavigate("team"))}
      title="Profile & Avatar Settings"
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#efad73] text-xs font-bold ring-2 ring-transparent transition hover:ring-[#173f2b]/25"
      aria-label={`${displayName} profile`}
    >
      {initialsFor(displayName)}
    </button>
    {searchOpen && createPortal(
      <div className="fixed inset-0 z-[70] flex items-start justify-center bg-[#102018]/45 px-4 pt-[12vh] backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Search workspace" onMouseDown={() => setSearchOpen(false)}>
        <section className="w-full max-w-lg overflow-hidden rounded-[24px] border border-white/60 bg-[#fffdf7] shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
          <div className="flex items-center gap-3 border-b border-black/[.07] px-4">
            <Search size={19} className="text-[#4b7a5e]" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" && flatActions.length > 0) {
                  event.preventDefault();
                  setActiveIndex((i) => (i + 1) % flatActions.length);
                } else if (event.key === "ArrowUp" && flatActions.length > 0) {
                  event.preventDefault();
                  setActiveIndex((i) => (i - 1 + flatActions.length) % flatActions.length);
                } else if (event.key === "Enter" && flatActions[activeIndex]) {
                  event.preventDefault();
                  flatActions[activeIndex]();
                }
              }}
              className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none"
              placeholder="Jump to view, room, task, or command…"
              aria-label="Search destinations"
            />
            <button type="button" className="rounded-lg bg-black/5 px-2 py-1 text-xs text-[#68736b] cursor-pointer" onClick={() => setSearchOpen(false)}>Esc</button>
          </div>
          <div className="max-h-[55vh] overflow-auto p-2">
            {matches.length > 0 && (
              <>
                <div className="px-3 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[.16em] text-[#7a857d]">Destinations</div>
                {matches.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { onNavigate(item.id); setSearchOpen(false); setQuery(""); }}
                    className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${activeIndex === idx ? "bg-[#edf3e7]" : "hover:bg-[#edf3e7]"}`}
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-xl bg-black/[.04] text-[#326447] group-hover:bg-white"><item.icon size={16} /></span>
                    <span className="flex-1 font-semibold">{item.label}</span>
                    <span className="text-xs text-[#8a938d]">{item.group}</span>
                  </button>
                ))}
              </>
            )}
            {roomMatches.length > 0 && (
              <>
                <div className="px-3 pb-1.5 pt-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#7a857d]">Walk to Office Room</div>
                {roomMatches.map((room, rIdx) => {
                  const flatIdx = matches.length + rIdx;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => flatActions[flatIdx]?.()}
                      className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${activeIndex === flatIdx ? "bg-[#edf3e7]" : "hover:bg-[#edf3e7]"}`}
                    >
                      <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-[#326447]"><MapPin size={16} /></span>
                      <span className="flex-1 font-semibold">{room.name}</span>
                      <span className="text-xs text-[#8a938d]">Walk here</span>
                    </button>
                  );
                })}
              </>
            )}
            {taskMatches.length > 0 && (
              <>
                <div className="px-3 pb-1.5 pt-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#7a857d]">Tasks</div>
                {taskMatches.map((task, tIdx) => {
                  const flatIdx = matches.length + roomMatches.length + tIdx;
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => flatActions[flatIdx]?.()}
                      className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${activeIndex === flatIdx ? "bg-[#edf3e7]" : "hover:bg-[#edf3e7]"}`}
                    >
                      <span className="grid h-8 w-8 place-items-center rounded-xl bg-amber-50 text-amber-700"><CheckSquare2 size={16} /></span>
                      <span className="flex-1 truncate font-semibold">{task.title}</span>
                      <span className="text-xs text-[#8a938d]">{task.status}</span>
                    </button>
                  );
                })}
              </>
            )}
            {projectMatches.length > 0 && (
              <>
                <div className="px-3 pb-1.5 pt-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#7a857d]">Projects</div>
                {projectMatches.map((proj, pIdx) => {
                  const flatIdx = matches.length + roomMatches.length + taskMatches.length + pIdx;
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => flatActions[flatIdx]?.()}
                      className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${activeIndex === flatIdx ? "bg-[#edf3e7]" : "hover:bg-[#edf3e7]"}`}
                    >
                      <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-[#326447]"><FolderKanban size={16} /></span>
                      <span className="flex-1 truncate font-semibold">{proj.name}</span>
                      <span className="text-xs text-[#8a938d] capitalize">{proj.status}</span>
                    </button>
                  );
                })}
              </>
            )}
            {quickCommands.length > 0 && (
              <>
                <div className="px-3 pb-1.5 pt-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#7a857d]">Quick Actions</div>
                {quickCommands.map((cmd, cIdx) => {
                  const flatIdx = matches.length + roomMatches.length + taskMatches.length + projectMatches.length + cIdx;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      onClick={() => flatActions[flatIdx]?.()}
                      className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${activeIndex === flatIdx ? "bg-[#edf3e7]" : "hover:bg-[#edf3e7]"}`}
                    >
                      <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#173f2b] text-[#c8f560]"><Sparkles size={15} /></span>
                      <span className="flex-1 font-semibold">{cmd.label}</span>
                      <span className="text-xs text-[#8a938d]">{cmd.hint}</span>
                    </button>
                  );
                })}
              </>
            )}
            {flatActions.length === 0 && (
              <div className="p-8 text-center">
                <Search className="mx-auto text-[#a0aaa3]" size={24} />
                <div className="mt-3 text-sm font-semibold">No destination found</div>
                <div className="mt-1 text-xs text-[#68736b]">Try projects, tasks, rooms, or team.</div>
              </div>
            )}
          </div>
        </section>
      </div>,
      document.body
    )}
  </header>;
}

function NotificationMenu() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<WorkspaceNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const unread = items.filter((item) => !item.readAt).length;

  useEffect(() => {
    let active = true;
    void fetchNotifications()
      .then((loaded) => { if (active) setItems(loaded); })
      .catch(() => { /* ignore initial badge load errors */ });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const toggle = async () => {
    const next = !open; setOpen(next);
    if (next) {
      setLoading(true);
      setLoadError(null);
      try { setItems(await fetchNotifications()); }
      catch (cause) { setLoadError(cause instanceof Error ? cause.message : "Could not load notifications."); }
      finally { setLoading(false); }
    }
  };
  const read = async (item: WorkspaceNotification) => {
    if (item.readAt) return;
    try {
      await markNotificationRead(item.id);
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry));
    } catch {
      // Keep UI responsive even if mark-read fails transiently
    }
  };
  const markAllRead = async () => {
    const unreadItems = items.filter((item) => !item.readAt);
    try {
      await Promise.all(unreadItems.map((item) => markNotificationRead(item.id)));
      const nowIso = new Date().toISOString();
      setItems((current) => current.map((entry) => entry.readAt ? entry : { ...entry, readAt: nowIso }));
    } catch {
      // Keep existing state if batch update fails
    }
  };

  return <div ref={containerRef} className="relative">
    <Button variant="ghost" size="icon" aria-label="Notifications" aria-expanded={open} className="relative" onClick={() => void toggle()}>
      <Bell size={19} />
      {unread > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#ff8a4c]" />}
    </Button>
    {open && <div className="absolute right-0 top-12 z-50 w-80 overflow-hidden rounded-2xl border border-black/10 bg-[#fffdf7] shadow-2xl">
      <div className="flex items-center justify-between border-b border-black/[.07] p-4">
        <div>
          <h3 className="text-sm font-bold">Notifications</h3>
          <p className="mt-0.5 text-xs text-[#68736b]">{unread} unread</p>
        </div>
        {unread > 0 && (
          <button type="button" onClick={() => void markAllRead()} className="text-xs font-semibold text-[#397455] hover:underline cursor-pointer">
            Mark all read
          </button>
        )}
      </div>
      {loadError && <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">{loadError}</div>}
      {loading ? <div className="grid place-items-center p-8"><Loader2 className="animate-spin" size={18} /></div> : <div className="max-h-80 overflow-auto">{items.map((item) => <button type="button" key={item.id} onClick={() => void read(item)} className={`block w-full border-b border-black/[.05] p-4 text-left transition last:border-0 hover:bg-black/[.02] cursor-pointer ${item.readAt ? "opacity-60" : "bg-[#f4f8ed]"}`}><div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">{item.title}</span><span className="text-[10px] text-[#879087] shrink-0">{new Date(item.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></div><div className="mt-1 text-xs text-[#68736b]">{item.body}</div></button>)}{items.length === 0 && <div className="p-8 text-center text-sm text-[#68736b]">You’re all caught up.</div>}</div>}
    </div>}
  </div>;
}

function OfficeHud({
  rightRail,
  onToggleRail,
  tasks,
  displayName,
  isFullOffice,
  onToggleFullOffice,
  showMinimap,
  onToggleMinimap,
  workspaceId,
  onOpenDM,
}: {
  rightRail: boolean;
  onToggleRail: () => void;
  tasks: { id?: string; title?: string; priority?: string; status: string }[];
  displayName: string;
  isFullOffice?: boolean;
  onToggleFullOffice?: () => void;
  showMinimap: boolean;
  onToggleMinimap: () => void;
  workspaceId: string;
  onOpenDM: (peer: { id: string; name: string }) => void;
}) {
  const playerRoomId = useOfficeStore((state) => state.player.roomId);
  const remotePlayers = useOfficeStore((state) => state.remotePlayers);
  const connectionState = useOfficeStore((state) => state.connectionState);
  const lightingMode = useOfficeStore((state) => state.lightingMode);
  const cycleLightingMode = useOfficeStore((state) => state.cycleLightingMode);
  const lofiPlaying = useOfficeStore((state) => state.lofiPlaying);
  const toggleLofi = useOfficeStore((state) => state.toggleLofi);
  const isCaffeinated = useOfficeStore((state) => state.isCaffeinated);
  const isSitting = useOfficeStore((state) => state.isSitting);
  const setIsSitting = useOfficeStore((state) => state.setIsSitting);
  const viewMode = useOfficeStore((state) => state.viewMode);
  const toggleViewMode = useOfficeStore((state) => state.toggleViewMode);
  const qualityMode = useOfficeStore((state) => state.qualityMode);
  const setQualityMode = useOfficeStore((state) => state.setQualityMode);
  const activeAppStatus = useOfficeStore((state) => state.activeAppStatus);
  const layoutError = useOfficeStore((state) => state.layoutError);
  const setLayoutError = useOfficeStore((state) => state.setLayoutError);
  const [nextMeeting, setNextMeeting] = useState<Meeting | null>(null);
  const [peopleQuery, setPeopleQuery] = useState("");
  const onlineCount = Object.keys(remotePlayers).length + 1;

  useEffect(() => {
    if (!rightRail) return;
    let active = true;
    void fetchMeetings(workspaceId).then((meetings) => {
      if (!active) return;
      const now = Date.now();
      const upcoming = meetings
        .filter((m) => new Date(m.endsAt).getTime() >= now)
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0] || null;
      setNextMeeting(upcoming);
    }).catch(() => {
      // Fall back to default meeting card
    });
    return () => { active = false; };
  }, [rightRail, workspaceId]);

  return (
    <>
      {/* Discreet Top-Left HUD */}
      <div className="absolute left-4 top-4 z-20 flex flex-col items-start gap-1.5 select-none">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-white/50 bg-[#fffdf7]/95 px-3 py-1.5 shadow-sm backdrop-blur-md text-xs font-bold text-[#173f2b]">
            <span className={`h-2.5 w-2.5 rounded-full ${connectionState === "connected" ? "bg-[#52aa72]" : connectionState === "offline" ? "bg-[#d46b52]" : "animate-pulse bg-[#e5a13e]"}`} />
            <span>{connectionState === "connected" ? `${onlineCount} online` : "Connecting…"}</span>
            {Object.values(remotePlayers).slice(0, 2).map((remote) => (
              <span key={remote.id} className="hidden sm:flex items-center gap-1 font-normal text-[#68736b] text-[11px]">
                <span className="text-black/30">·</span>
                <span className="font-semibold text-[#173f2b]">{remote.name}:</span>
                <span className="text-blue-600 font-medium">{remote.status || "available"}</span>
              </span>
            ))}
            {Object.keys(remotePlayers).length > 2 && (
              <button
                type="button"
                onClick={onToggleRail}
                className="hidden sm:inline rounded-md bg-black/5 px-1.5 py-0.5 text-[10px] font-bold text-[#173f2b] hover:bg-black/10 cursor-pointer"
                title="View everyone in the People panel"
              >
                +{Object.keys(remotePlayers).length - 2} more
              </button>
            )}
            {isCaffeinated && (
              <span className="flex items-center gap-1 rounded-md bg-amber-100 border border-amber-300 text-amber-800 px-1.5 py-0.5 text-[10px] font-bold">
                <Coffee size={10} /> +30%
              </span>
            )}
            {isSitting && (
              <button
                type="button"
                onClick={() => setIsSitting(false)}
                className="rounded-md bg-blue-100 border border-blue-300 text-blue-800 px-1.5 py-0.5 text-[10px] font-bold hover:bg-blue-200 transition cursor-pointer"
                title="Click or press F / WASD to stand up"
              >
                🪑 Seated
              </button>
            )}
          </div>

          {/* Quick icon actions: Fullscreen, Lighting, Lofi, View Mode */}
          <div className="flex items-center gap-1 rounded-xl border border-white/50 bg-[#fffdf7]/95 p-1 shadow-sm backdrop-blur-md">
            {onToggleFullOffice && (
              <button
                type="button"
                onClick={onToggleFullOffice}
                aria-label={isFullOffice ? "Exit fullscreen office" : "Maximize office screen"}
                className={`grid h-7 w-7 place-items-center rounded-lg text-xs transition cursor-pointer ${
                  isFullOffice ? "bg-[#173f2b] text-[#c8f560]" : "text-[#3a443e] hover:bg-black/5"
                }`}
                title={isFullOffice ? "Exit full office screen (ESC)" : "Maximize office area (Full Screen)"}
              >
                {isFullOffice ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
            )}
            <button
              type="button"
              onClick={cycleLightingMode}
              aria-label={`Cycle lighting mode (current: ${lightingMode})`}
              className="grid h-7 w-7 place-items-center rounded-lg text-[#3a443e] hover:bg-black/5 transition cursor-pointer"
              title={`Atmosphere Lighting: ${lightingMode.toUpperCase()}`}
            >
              {lightingMode === "day" ? <Sun size={14} className="text-amber-500" /> : lightingMode === "sunset" ? <Sunset size={14} className="text-orange-500" /> : <Moon size={14} className="text-blue-500" />}
            </button>
            <button
              type="button"
              onClick={toggleLofi}
              aria-label={lofiPlaying ? "Pause lofi ambient radio" : "Play lofi ambient radio"}
              aria-pressed={lofiPlaying}
              className={`grid h-7 w-7 place-items-center rounded-lg transition cursor-pointer ${
                lofiPlaying ? "bg-[#173f2b] text-[#c8f560]" : "text-[#3a443e] hover:bg-black/5"
              }`}
              title={lofiPlaying ? "Lofi Radio: Playing ♫" : "Toggle Lofi Ambient Radio"}
            >
              <Radio size={14} className={lofiPlaying ? "animate-pulse text-[#c8f560]" : ""} />
            </button>
            <button
              type="button"
              onClick={toggleViewMode}
              aria-pressed={viewMode === "3d"}
              aria-label={viewMode === "3d" ? "Switch to 2D Blueprint" : "Switch to 3D Office"}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                viewMode === "3d" ? "bg-[#173f2b] text-[#c8f560]" : "bg-black/5 text-[#173f2b] hover:bg-black/10"
              }`}
              title={viewMode === "3d" ? "Currently in 3D Isometric View (Click for 2D Blueprint)" : "Currently in 2D Blueprint (Click for 3D Office)"}
            >
              {viewMode === "3d" ? <LayoutGrid size={12} className="text-[#c8f560]" /> : <Map size={12} className="text-[#397455]" />}
              <span>{viewMode === "3d" ? "3D Office" : "2D Blueprint"}</span>
            </button>
            {viewMode === "3d" && (
              <button
                type="button"
                aria-pressed={qualityMode === "high"}
                onClick={() => {
                  setQualityMode(qualityMode === "high" ? "reduced" : "high");
                  playSlideClick();
                }}
                className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition cursor-pointer ${
                  qualityMode === "high" ? "bg-[#eef6e6] text-[#173f2b]" : "bg-amber-100 text-amber-900"
                }`}
                title={qualityMode === "high" ? "3D Graphics: High (click for Eco battery mode)" : "3D Graphics: Eco mode (click for High fidelity)"}
                aria-label="Toggle 3D graphics quality"
              >
                <Sparkles size={12} />
                <span className="hidden md:inline">{qualityMode === "high" ? "HQ" : "Eco"}</span>
              </button>
            )}
          </div>
        </div>

        <p className="hidden rounded-lg border border-white/40 bg-[#fffdf7]/80 px-2.5 py-0.5 text-[11px] font-medium text-[#536159] shadow-2xs backdrop-blur-xs xl:inline-block">
          Move with WASD or arrow keys · Click floor to walk · Press E to interact
        </p>
        {layoutError && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50/95 px-3 py-1.5 text-xs font-medium text-red-800 shadow-sm backdrop-blur-md">
            <span>{layoutError}</span>
            <button type="button" onClick={() => setLayoutError(null)} className="rounded p-0.5 hover:bg-red-100 cursor-pointer" aria-label="Dismiss layout error">
              <X size={13} />
            </button>
          </div>
        )}
      </div>

      {/* Office Minimap Popover */}
      {showMinimap && <OfficeMinimap open={showMinimap} onToggle={onToggleMinimap} />}

      {/* In the office People Rail */}
      {rightRail && (
        <aside className="absolute right-4 top-4 z-30 w-72 rounded-[24px] border border-white/55 bg-[#fffdf7]/[.96] p-4 shadow-2xl backdrop-blur-md animate-in slide-in-from-right-4 duration-200">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">In the office</h2>
              <p className="mt-0.5 text-[10px] text-[#68736b]">See who is available now</p>
            </div>
            <div className="flex items-center gap-1">
              <Badge className="bg-[#e5f3e7] text-[#276141]">{onlineCount} online</Badge>
              <button type="button" aria-label="Close people panel" onClick={onToggleRail} className="grid h-8 w-8 place-items-center rounded-lg text-[#68736b] hover:bg-black/5 cursor-pointer">
                <X size={15} />
              </button>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <div className="relative grid h-10 w-10 place-items-center rounded-full bg-[#efad73] text-xs font-bold">
              {initialsFor(displayName)}
              <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-[#55ac74]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold truncate">{displayName} (You)</div>
              <div className="text-xs text-[#68736b]">{OFFICE_ROOMS.find((room) => room.id === playerRoomId)?.shortName ?? "Open workspace"}</div>
            </div>
          </div>

          {/* Gather.town App Status Tag Picker */}
          <div className="mt-2.5 flex items-center gap-1 overflow-x-auto pb-1 text-[10px]">
            <span className="text-[#68736b] font-medium shrink-0">Status:</span>
            {["VS Code", "Figma", "PR Review", "Deep Focus", "Break"].map((status) => {
              const active = activeAppStatus === status;
              return (
                <button
                  type="button"
                  key={status}
                  aria-pressed={active}
                  onClick={() => {
                    useOfficeStore.getState().setActiveAppStatus(active ? null : status);
                    playSlideClick();
                  }}
                  className={`rounded-md px-1.5 py-0.5 font-bold transition shrink-0 cursor-pointer ${
                    active ? "bg-[#173f2b] text-[#c8f560]" : "bg-black/5 text-[#4a5568] hover:bg-black/10"
                  }`}
                >
                  {status}
                </button>
              );
            })}
          </div>

          <div className="mt-3 relative">
            <Search size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#68736b]" />
            <input
              type="search"
              value={peopleQuery}
              onChange={(e) => setPeopleQuery(e.target.value)}
              placeholder="Filter teammates…"
              aria-label="Filter teammates in office"
              className="w-full rounded-xl border border-black/10 bg-white/80 py-1.5 pl-7 pr-2 text-[11px] outline-none focus:border-[#173f2b]"
            />
          </div>

          <div className="mt-2.5 flex flex-col gap-2 max-h-[34vh] overflow-y-auto pr-0.5">
            {(() => {
              const q = peopleQuery.trim().toLowerCase();
              const remoteList = Object.values(remotePlayers);
              if (remoteList.length === 0) {
                if (hasSupabaseConfig && !isLocalWorkspaceId(workspaceId)) {
                  return (
                    <div className="rounded-2xl border border-dashed border-black/10 p-4 text-center text-[11px] text-[#68736b]">
                      <p>No teammates currently in the office. Invite your team or share this room link to collaborate live.</p>
                    </div>
                  );
                }
                const filteredAi = Object.values(AI_TEAMMATES).filter(
                  (t) => !q || `${t.name} ${t.role} ${t.department}`.toLowerCase().includes(q)
                );
                if (filteredAi.length === 0) {
                  return (
                    <div className="rounded-2xl border border-dashed border-black/10 p-3 text-center text-[11px] text-[#68736b]">
                      <p>No teammates match &ldquo;{peopleQuery.trim()}&rdquo;.</p>
                      <button type="button" onClick={() => setPeopleQuery("")} className="mt-1 font-semibold text-[#173f2b] underline cursor-pointer">
                        Clear filter
                      </button>
                    </div>
                  );
                }
                return filteredAi.map((teammate) => (
                  <div
                    key={teammate.id}
                    className="rounded-2xl border border-black/[.06] bg-white/70 p-2.5 transition hover:bg-white hover:shadow-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="relative grid h-8 w-8 place-items-center rounded-full text-xs font-bold text-white" style={{ background: teammate.color }}>
                        {teammate.name.slice(0, 2).toUpperCase()}
                        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border border-white bg-[#55ac74]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-[#17211b]">{teammate.name}</div>
                        <div className="text-[10px] text-[#68736b]">{teammate.role} · {teammate.department}</div>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-1.5 border-t border-black/[.05] pt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          useOfficeStore.getState().setClickTarget({ x: teammate.position[0], z: teammate.position[2] });
                          playChime();
                        }}
                        className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-black/[.04] hover:bg-black/[.08] py-1 text-[10px] font-bold text-[#17211b] cursor-pointer"
                        title="Walk to teammate"
                      >
                        <MapPin size={11} className="text-[#397455]" />
                        <span>Walk</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          useOfficeStore.getState().setLocatedPlayerId(teammate.id);
                          playChime();
                        }}
                        className="flex items-center justify-center gap-1 rounded-lg bg-sky-50 hover:bg-sky-100 px-2 py-1 text-[10px] font-bold text-sky-700 cursor-pointer"
                        title="Locate with Map Beacon"
                      >
                        <Eye size={11} />
                        <span>Locate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          useOfficeStore.getState().ringTeammate(teammate.id);
                          playChime();
                        }}
                        className="flex items-center justify-center gap-1 rounded-lg bg-amber-50 hover:bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-700 cursor-pointer"
                        title="Ring Bell / Wave"
                      >
                        <Bell size={11} />
                        <span>Ring</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDM({ id: teammate.id, name: teammate.name })}
                        aria-label={`Direct message ${teammate.name}`}
                        className="flex items-center justify-center gap-1 rounded-lg bg-[#173f2b]/10 hover:bg-[#173f2b]/15 px-2 py-1 text-[10px] font-bold text-[#173f2b] cursor-pointer"
                        title="Direct Message"
                      >
                        <MessageSquare size={11} />
                      </button>
                    </div>
                  </div>
                ));
              }

              const filteredRemotes = remoteList.filter(
                (r) => !q || `${r.name} ${r.status ?? ""} ${r.activeAppStatus ?? ""}`.toLowerCase().includes(q)
              );
              if (filteredRemotes.length === 0) {
                return (
                  <div className="rounded-2xl border border-dashed border-black/10 p-3 text-center text-[11px] text-[#68736b]">
                    <p>No teammates match &ldquo;{peopleQuery.trim()}&rdquo;.</p>
                    <button type="button" onClick={() => setPeopleQuery("")} className="mt-1 font-semibold text-[#173f2b] underline cursor-pointer">
                      Clear filter
                    </button>
                  </div>
                );
              }
              return filteredRemotes.map((remote) => (
                <div
                  key={remote.id}
                  className="rounded-2xl border border-black/[.06] bg-white/70 p-2.5 transition hover:bg-white hover:shadow-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="relative grid h-8 w-8 place-items-center rounded-full text-xs font-bold text-white" style={{ background: remote.color }}>
                      {remote.name.slice(0, 2).toUpperCase()}
                      <span className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border border-white ${remote.status === "focus" ? "bg-blue-500" : remote.status === "do_not_disturb" ? "bg-red-500" : remote.status === "away" ? "bg-amber-500" : "bg-[#55ac74]"}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-[#17211b]">{remote.name}</div>
                      <div className="text-[10px] text-[#68736b] truncate">
                        {OFFICE_ROOMS.find((room) => room.id === remote.roomId)?.shortName ?? "Open workspace"}
                        {remote.activeAppStatus ? ` · ${remote.activeAppStatus}` : ""}
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center gap-1.5 border-t border-black/[.05] pt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        useOfficeStore.getState().setClickTarget({ x: remote.x, z: remote.z });
                        playChime();
                      }}
                      className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-black/[.04] hover:bg-black/[.08] py-1 text-[10px] font-bold text-[#17211b] cursor-pointer"
                      title="Walk to teammate"
                    >
                      <MapPin size={11} className="text-[#397455]" />
                      <span>Walk</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        useOfficeStore.getState().setFollowingPlayerId(remote.id);
                        playChime();
                      }}
                      className="flex items-center justify-center gap-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 px-2 py-1 text-[10px] font-bold text-emerald-800 cursor-pointer"
                      title="Follow teammate"
                    >
                      <Navigation size={11} />
                      <span>Follow</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        useOfficeStore.getState().setLocatedPlayerId(remote.id);
                        playChime();
                      }}
                      className="flex items-center justify-center gap-1 rounded-lg bg-sky-50 hover:bg-sky-100 px-2 py-1 text-[10px] font-bold text-sky-700 cursor-pointer"
                      title="Locate with Map Beacon"
                    >
                      <Eye size={11} />
                      <span>Locate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        useOfficeStore.getState().ringTeammate(remote.id);
                        playChime();
                      }}
                      className="flex items-center justify-center gap-1 rounded-lg bg-amber-50 hover:bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-700 cursor-pointer"
                      title="Ring Bell / Wave"
                    >
                      <Bell size={11} />
                      <span>Ring</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDM({ id: remote.id, name: remote.name })}
                      aria-label={`Direct message ${remote.name}`}
                      className="flex items-center justify-center gap-1 rounded-lg bg-[#173f2b]/10 hover:bg-[#173f2b]/15 px-2 py-1 text-[10px] font-bold text-[#173f2b] cursor-pointer"
                      title="Direct Message"
                    >
                      <MessageSquare size={11} />
                    </button>
                  </div>
                </div>
              ));
            })()}
          </div>
          <div className="my-4 h-px bg-black/[.07]" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#68736b]">Today</span>
            <button type="button" aria-label="Open office task board" onClick={() => useOfficeStore.getState().openPanel("projects")} className="text-xs text-[#397455] underline underline-offset-2">{tasks.filter((task) => task.status !== "Done").length} open tasks</button>
          </div>
          {tasks.some((task) => task.status !== "Done" && task.title) && (
            <div className="mt-2 space-y-1">
              {tasks
                .filter((task) => task.status !== "Done" && task.title)
                .slice(0, 2)
                .map((task, idx) => (
                  <button
                    key={task.id ?? idx}
                    type="button"
                    onClick={() => useOfficeStore.getState().openPanel("projects")}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-black/[.06] bg-white/75 px-2.5 py-1.5 text-left text-[11px] font-medium text-[#17211b] hover:bg-white cursor-pointer"
                  >
                    <span className="truncate">{task.title}</span>
                    {task.priority && (
                      <span className="shrink-0 rounded bg-black/[.05] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#68736b]">
                        {task.priority}
                      </span>
                    )}
                  </button>
                ))}
            </div>
          )}
          <div className="mt-3 rounded-2xl bg-[#173f2b] p-3 text-[#f5f0e4]">
            <div className="text-xs text-white/55">
              {nextMeeting
                ? `Next meeting · ${new Date(nextMeeting.startsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
                : "Next meeting · 3:30 PM"}
            </div>
            <div className="mt-1 truncate text-sm font-semibold">
              {nextMeeting ? nextMeeting.title : "Weekly product pulse"}
            </div>
            <button onClick={() => useOfficeStore.getState().openPanel("meeting")} className="mt-3 w-full rounded-xl bg-[#c8f560] py-2 text-xs font-bold text-[#173f2b] cursor-pointer hover:bg-[#d5fa82] transition">
              View meeting
            </button>
          </div>
        </aside>
      )}
    </>
  );
}

function GatherBottomDock({
  huddle,
  proximity,
  displayName,
  onOpenMeeting,
  rightRail,
  onToggleRail,
  showMinimap,
  onToggleMinimap,
  showQuickChat,
  onToggleQuickChat,
  onOpenAvatarCustomizer,
  onOpenDeviceSettings,
}: {
  huddle: HuddleController;
  proximity: ProximityAudioController;
  displayName: string;
  onOpenMeeting: () => void;
  rightRail: boolean;
  onToggleRail: () => void;
  showMinimap: boolean;
  onToggleMinimap: () => void;
  showQuickChat: boolean;
  onToggleQuickChat: () => void;
  onOpenAvatarCustomizer?: () => void;
  onOpenDeviceSettings?: () => void;
}) {
  const isScreenSharing = useOfficeStore((state) => state.isScreenSharing);
  const zoomLevel = useOfficeStore((state) => state.zoomLevel);
  const zoomIn = useOfficeStore((state) => state.zoomIn);
  const zoomOut = useOfficeStore((state) => state.zoomOut);
  const viewMode = useOfficeStore((state) => state.viewMode);
  const toggleViewMode = useOfficeStore((state) => state.toggleViewMode);
  const qualityMode = useOfficeStore((state) => state.qualityMode);
  const setQualityMode = useOfficeStore((state) => state.setQualityMode);
  const cameraMode = useOfficeStore((state) => state.cameraMode);
  const toggleCameraMode = useOfficeStore((state) => state.toggleCameraMode);
  const triggerEmote = useOfficeStore((state) => state.triggerEmote);
  const remotePlayers = useOfficeStore((state) => state.remotePlayers);
  const onlineCount = Object.keys(remotePlayers).length + 1;
  const isMapmakerOpen = useOfficeStore((state) => state.isMapmakerOpen);
  const canEditLayout = useOfficeStore((state) => state.canEditLayout);
  const toggleMapmaker = useOfficeStore((state) => state.toggleMapmaker);
  const setIsMapmakerOpen = useOfficeStore((state) => state.setIsMapmakerOpen);
  const selectedCatalogAsset = useOfficeStore((state) => state.selectedCatalogAsset);
  const setSelectedCatalogAsset = useOfficeStore((state) => state.setSelectedCatalogAsset);
  const isDancing = useOfficeStore((state) => state.isDancing);
  const setIsDancing = useOfficeStore((state) => state.setIsDancing);

  const [showEmotePicker, setShowEmotePicker] = useState(false);

  useEffect(() => {
    if (!showEmotePicker && !isMapmakerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (showEmotePicker) setShowEmotePicker(false);
      else if (isMapmakerOpen) {
        setSelectedCatalogAsset(null);
        setIsMapmakerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showEmotePicker, isMapmakerOpen, setIsMapmakerOpen, setSelectedCatalogAsset]);

  const localParticipant = Object.values(huddle.participants).find((p) => p.isLocal);
  const inCall = huddle.status === "connected";

  const emotes = [
    { emoji: "🚀", label: "Ship it!" },
    { emoji: "🔥", label: "Fire" },
    { emoji: "💡", label: "Idea" },
    { emoji: "👏", label: "Applause" },
    { emoji: "☕", label: "Coffee" },
    { emoji: "🎉", label: "Celebrate" },
    { emoji: "❤️", label: "Love" },
    { emoji: "👀", label: "Looking" },
  ];

  return (
    <>
      <div className="absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl border border-white/40 bg-[#fffdf7]/95 p-1.5 shadow-2xl backdrop-blur-md select-none">
      {/* Microphone Toggle */}
      <button
        type="button"
        onClick={() => (inCall ? huddle.toggleMicrophone() : onOpenMeeting())}
        aria-label={localParticipant?.microphoneEnabled ? "Mute microphone" : "Unmute microphone"}
        className={`flex h-10 items-center gap-2 rounded-xl px-3 text-xs font-bold transition shadow-xs cursor-pointer ${
          localParticipant?.microphoneEnabled
            ? "bg-emerald-600 text-white hover:bg-emerald-700"
            : "bg-red-500/10 text-red-600 border border-red-200 hover:bg-red-500/20"
        }`}
        title={localParticipant?.microphoneEnabled ? "Mute Microphone" : "Unmute Microphone"}
      >
        {localParticipant?.microphoneEnabled ? <Mic size={16} /> : <MicOff size={16} />}
        <span className="hidden sm:inline">{localParticipant?.microphoneEnabled ? "Mic On" : "Muted"}</span>
      </button>

      {/* Camera Toggle */}
      <button
        type="button"
        onClick={() => (inCall ? huddle.toggleCamera() : onOpenMeeting())}
        aria-label={localParticipant?.cameraEnabled ? "Turn off camera" : "Turn on camera"}
        className={`grid h-10 w-10 place-items-center rounded-xl text-xs font-bold transition shadow-xs cursor-pointer ${
          localParticipant?.cameraEnabled
            ? "bg-emerald-600 text-white hover:bg-emerald-700"
            : "border border-black/10 bg-white/80 text-[#68736b] hover:bg-black/5"
        }`}
        title={localParticipant?.cameraEnabled ? "Turn Off Camera" : "Turn On Camera"}
      >
        {localParticipant?.cameraEnabled ? <Video size={16} /> : <VideoOff size={16} />}
      </button>

      {/* Screen Share */}
      <button
        type="button"
        onClick={isScreenSharing ? stopScreenShare : () => startScreenShare(displayName)}
        aria-label={isScreenSharing ? "Stop screen share" : "Share screen"}
        className={`grid h-10 w-10 place-items-center rounded-xl text-xs font-bold transition shadow-xs cursor-pointer ${
          isScreenSharing
            ? "bg-amber-500 text-white hover:bg-amber-600 animate-pulse"
            : "border border-black/10 bg-white/80 text-[#68736b] hover:bg-black/5 hover:text-[#173f2b]"
        }`}
        title={isScreenSharing ? "Stop Screen Share" : "Share Screen to TV / Room"}
      >
        <MonitorUp size={16} />
      </button>

      {/* Proximity Audio Control */}
      <button
        type="button"
        onClick={proximity.toggle}
        aria-label={proximity.enabled ? "Disable proximity audio" : "Enable proximity audio"}
        className={`flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition shadow-xs cursor-pointer ${
          proximity.active
            ? "bg-[#173f2b] text-[#c8f560]"
            : proximity.enabled
            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
            : "border border-black/10 bg-white/80 text-[#68736b] hover:bg-black/5"
        }`}
        title={
          proximity.active
            ? `Proximity audio connected (${proximity.group?.names.join(", ")})`
            : proximity.enabled
            ? "Proximity audio ready · Walk near someone to connect"
            : "Click to enable proximity audio"
        }
      >
        {proximity.active ? <AudioLines size={16} className="text-[#c8f560] animate-pulse" /> : <VolumeX size={16} />}
        <span className="hidden md:inline">
          {proximity.active ? "Proximity audio active" : proximity.enabled ? "Proximity audio ready" : "Proximity audio off"}
        </span>
        {proximity.group && (
          <span className="sr-only sm:not-sr-only text-[10px] text-white/80">
            {proximity.group.names.join(", ")} nearby
          </span>
        )}
      </button>

      {/* Huddle / Call */}
      <button
        type="button"
        onClick={onOpenMeeting}
        aria-label={inCall ? `${Object.keys(huddle.participants).length} in call` : "Start huddle"}
        className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition shadow-xs cursor-pointer ${
          inCall ? "bg-[#173f2b] text-[#c8f560]" : "border border-black/10 bg-white/80 text-[#173f2b] hover:bg-black/5"
        }`}
        title={inCall ? "Active Huddle" : "Start Huddle"}
      >
        <Headphones size={16} />
        <span className="hidden lg:inline">{inCall ? `${Object.keys(huddle.participants).length} in call` : "Start huddle"}</span>
      </button>

      <div className="mx-1 h-6 w-px bg-black/10" />

      {/* React / Emote Picker */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowEmotePicker((v) => !v)}
          aria-label="Quick reactions"
          aria-expanded={showEmotePicker}
          className={`grid h-10 w-10 place-items-center rounded-xl border border-black/10 text-xs font-bold transition shadow-xs cursor-pointer ${
            showEmotePicker ? "bg-amber-100 text-amber-900 border-amber-300" : "bg-white/80 text-[#ff8a4c] hover:bg-black/5"
          }`}
          title="Quick Reactions (Shortcut: Z)"
        >
          <Smile size={18} />
        </button>
        {showEmotePicker && (
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 mb-1 flex flex-col gap-1.5 rounded-2xl border border-black/10 bg-[#fffdf7] p-2.5 shadow-2xl backdrop-blur-md animate-in zoom-in-95 duration-150 z-40">
            <div className="px-2 py-0.5 text-[10px] font-bold text-[#68736b] uppercase tracking-wider text-center">
              Reactions (Z)
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {emotes.map((item) => (
                <button
                  type="button"
                  key={item.emoji}
                  aria-label={item.label}
                  onClick={() => {
                    triggerEmote(item.emoji);
                    playChime();
                    setShowEmotePicker(false);
                  }}
                  className="flex flex-col items-center justify-center h-10 w-10 rounded-xl hover:bg-black/5 text-xl transition active:scale-90 cursor-pointer"
                  title={item.label}
                >
                  <span>{item.emoji}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setIsDancing(!isDancing);
                if (!isDancing) triggerEmote("🎵");
                setShowEmotePicker(false);
              }}
              className={`mt-1 w-full rounded-xl py-1.5 text-[11px] font-bold transition cursor-pointer ${
                isDancing ? "bg-[#173f2b] text-[#c8f560]" : "bg-black/5 text-[#17211b] hover:bg-black/10"
              }`}
            >
              {isDancing ? "💃 Stop Dancing" : "💃 Dance Mode (Z)"}
            </button>
          </div>
        )}
      </div>

      {/* 3D vs 2D Toggle */}
      <button
        onClick={toggleViewMode}
        className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition shadow-xs cursor-pointer ${
          viewMode === "3d"
            ? "border-[#173f2b] bg-[#173f2b] text-[#c8f560]"
            : "border-black/10 bg-white/80 text-[#173f2b] hover:bg-black/5"
        }`}
        title={viewMode === "3d" ? "Switch to 2D Blueprint Map" : "Switch to 3D Virtual Office"}
      >
        <LayoutGrid size={16} />
        <span>{viewMode === "3d" ? "3D Office" : "2D Blueprint"}</span>
      </button>

      {/* Camera Angle Toggle in 3D */}
      {viewMode === "3d" && (
        <button
          onClick={toggleCameraMode}
          className={`flex h-10 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition shadow-xs cursor-pointer ${
            cameraMode === "follow"
              ? "border-emerald-600 bg-emerald-50 text-emerald-800"
              : "border-black/10 bg-white/80 text-[#173f2b] hover:bg-black/5"
          }`}
          title={cameraMode === "follow" ? "Camera: Following Avatar (Press V to toggle Overview)" : "Camera: Full Office Overview (Press V to Follow)"}
        >
          <Compass size={16} />
          <span className="hidden sm:inline">{cameraMode === "follow" ? "Follow (V)" : "Overview (V)"}</span>
        </button>
      )}

      {/* Minimap Toggle */}
      <button
        onClick={onToggleMinimap}
        aria-label={showMinimap ? "Collapse office map" : "Expand office map"}
        className={`grid h-10 w-10 place-items-center rounded-xl border border-black/10 text-xs font-bold transition shadow-xs cursor-pointer ${
          showMinimap ? "bg-[#173f2b] text-[#c8f560]" : "bg-white/80 text-[#173f2b] hover:bg-black/5"
        }`}
        title={showMinimap ? "Collapse office map" : "Expand office map"}
      >
        <Map size={16} />
      </button>

      {/* Avatar Customization */}
      {onOpenAvatarCustomizer && (
        <button
          onClick={onOpenAvatarCustomizer}
          aria-label="Customize Avatar"
          className="grid h-10 w-10 place-items-center rounded-xl border border-black/10 bg-white/80 text-[#173f2b] hover:bg-black/5 text-xs font-bold transition shadow-xs cursor-pointer"
          title="Customize 3D Avatar (Outfit, Hair, Status)"
        >
          <Palette size={16} />
        </button>
      )}

      {/* Media Device Settings */}
      {onOpenDeviceSettings && (
        <button
          onClick={onOpenDeviceSettings}
          aria-label="Media Device Settings"
          className="grid h-10 w-10 place-items-center rounded-xl border border-black/10 bg-white/80 text-[#173f2b] hover:bg-black/5 text-xs font-bold transition shadow-xs cursor-pointer"
          title="Media Settings (Microphone, Speaker, Camera Devices)"
        >
          <Headphones size={16} />
        </button>
      )}

      {/* Mapmaker Build Mode Toggle (owners & admins only) */}
      {canEditLayout && (
        <button
          onClick={() => {
            toggleMapmaker();
            playSlideClick();
          }}
          aria-label="Toggle Mapmaker (Build Mode)"
          className={`flex h-10 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition shadow-xs cursor-pointer ${
            isMapmakerOpen
              ? "border-[#173f2b] bg-[#173f2b] text-[#c8f560]"
              : "border-black/10 bg-white/80 text-[#173f2b] hover:bg-black/5"
          }`}
          title={isMapmakerOpen ? "Exit Mapmaker (Build Mode)" : "Mapmaker: Place furniture, plants & retro arcade"}
        >
          <PenTool size={16} />
          <span className="hidden xl:inline">{isMapmakerOpen ? "Build Mode" : "Build"}</span>
        </button>
      )}

      {/* Quick Chat Drawer Toggle */}
      <button
        type="button"
        onClick={onToggleQuickChat}
        aria-label={showQuickChat ? "Close office chat" : "Open office chat"}
        aria-expanded={showQuickChat}
        className={`grid h-10 w-10 place-items-center rounded-xl border border-black/10 text-xs font-bold transition shadow-xs cursor-pointer ${
          showQuickChat ? "bg-[#173f2b] text-[#c8f560]" : "bg-white/80 text-[#173f2b] hover:bg-black/5"
        }`}
        title="Office Chat Drawer (Shortcut: C)"
      >
        <MessageSquare size={16} />
      </button>

      {/* People Toggle */}
      <button
        type="button"
        onClick={onToggleRail}
        aria-label={rightRail ? "Close people and tasks panel" : "Open people and tasks panel"}
        aria-expanded={rightRail}
        className={`flex h-10 items-center gap-1.5 rounded-xl border border-black/10 px-2.5 text-xs font-bold transition shadow-xs cursor-pointer ${
          rightRail ? "bg-[#173f2b] text-[#c8f560]" : "bg-white/80 text-[#173f2b] hover:bg-black/5"
        }`}
        title={rightRail ? "Hide Teammates" : "View Teammates & Tasks"}
      >
        <Users size={16} />
        <span className="rounded-full bg-black/5 px-1.5 py-0.2 text-[10px]">{onlineCount}</span>
      </button>

      {/* Zoom Controls */}
      <div className="hidden sm:flex items-center rounded-xl border border-black/10 bg-white/60 shadow-xs">
        <button
          type="button"
          onClick={zoomOut}
          aria-label="Zoom out"
          className="px-2 py-1.5 text-xs font-bold text-[#173f2b] hover:bg-black/5 transition rounded-l-xl cursor-pointer"
          title="Zoom Out"
        >
          −
        </button>
        <span className="px-1 text-[10px] font-semibold text-[#68736b] select-none">
          {Math.round(zoomLevel * 100)}%
        </span>
        <button
          type="button"
          onClick={zoomIn}
          aria-label="Zoom in"
          className="px-2 py-1.5 text-xs font-bold text-[#173f2b] hover:bg-black/5 transition rounded-r-xl cursor-pointer"
          title="Zoom In"
        >
          +
        </button>
      </div>
    </div>

    {/* Mapmaker Asset Drawer Tray */}
    {canEditLayout && isMapmakerOpen && (
      <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/30 bg-[#121c17]/95 p-2 shadow-2xl backdrop-blur-md text-white animate-in slide-in-from-bottom-2 duration-150">
        <div className="flex items-center gap-2 px-2.5 border-r border-white/15">
          <span className="h-2 w-2 rounded-full bg-[#c8f560] animate-pulse" />
          <span className="text-xs font-bold text-[#c8f560]">Mapmaker</span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto max-w-[55vw] py-0.5 px-1">
          {OFFICE_ASSET_KEYS.map((key) => {
            const asset = OFFICE_OBJECT_CATALOG[key];
            const isSelected = selectedCatalogAsset === key;
            return (
              <button
                type="button"
                key={key}
                aria-pressed={isSelected}
                onClick={() => {
                  setSelectedCatalogAsset(isSelected ? null : key);
                  playSlideClick();
                }}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  isSelected
                    ? "bg-[#c8f560] text-[#121c17] font-bold shadow-md"
                    : "bg-white/10 text-white/80 hover:bg-white/20"
                }`}
                title={`${asset.label} (${asset.width}m x ${asset.depth}m)`}
              >
                <span>{key === "arcade_machine" ? "🕹️" : key === "planter" ? "🪴" : key === "coffee_machine" ? "☕" : key === "whiteboard" ? "📋" : key === "focus_pod" ? "🎙️" : "🪑"}</span>
                <span className="truncate max-w-[120px]">{asset.label}</span>
              </button>
            );
          })}
        </div>

        <span className="hidden lg:inline text-[11px] text-white/65 px-2 border-l border-white/15">
          Click map to place · Click object to rotate · Shift+click to delete
        </span>

        <button
          type="button"
          onClick={() => {
            setSelectedCatalogAsset(null);
            setIsMapmakerOpen(false);
            playChime();
          }}
          className="ml-1 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-bold text-white transition cursor-pointer"
        >
          Done
        </button>
      </div>
    )}
  </>
  );
}

function OfficeMinimap({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const player = useOfficeStore((state) => state.player);
  const remotePlayers = useOfficeStore((state) => state.remotePlayers);
  const totalW = OFFICE_BOUNDS.maxX - OFFICE_BOUNDS.minX;
  const totalH = OFFICE_BOUNDS.maxZ - OFFICE_BOUNDS.minZ;
  const mapX = (x: number) => `${((x - OFFICE_BOUNDS.minX) / totalW) * 100}%`;
  const mapY = (z: number) => `${((z - OFFICE_BOUNDS.minZ) / totalH) * 100}%`;
  const jump = (room: (typeof OFFICE_ROOMS)[number]) => {
    useOfficeStore.getState().setClickTarget(room.destination);
    useOfficeStore.getState().setCameraMode("top");
  };
  const respawn = () => {
    useOfficeStore.getState().setClickTarget(null);
    useOfficeStore.getState().setIsSitting(false);
    useOfficeStore.getState().setPlayerTransform(0, 4.8, Math.PI);
    playChime();
  };
  const walkToMapClick = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    const targetX = OFFICE_BOUNDS.minX + nx * totalW;
    const targetZ = OFFICE_BOUNDS.minZ + ny * totalH;
    useOfficeStore.getState().setClickTarget({ x: targetX, z: targetZ });
    playSlideClick();
  };

  if (!open) return null;

  return (
    <section className="absolute bottom-20 right-4 z-30 w-72 overflow-hidden rounded-2xl border border-white/55 bg-[#fffdf7]/95 p-3 shadow-2xl backdrop-blur-md animate-in zoom-in-95 duration-150" aria-label="Office map">
      <div className="flex items-center justify-between pb-2 border-b border-black/10">
        <div className="flex items-center gap-2">
          <Map size={16} className="text-[#173f2b]" />
          <span className="text-xs font-bold text-[#173f2b]">Office Map</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={respawn}
            className="flex items-center gap-1 rounded-lg bg-black/5 px-2 py-1 text-[10px] font-bold text-[#173f2b] hover:bg-black/10 cursor-pointer"
            title="Respawn at Reception"
            aria-label="Respawn at Reception"
          >
            <RotateCcw size={11} />
            <span>Respawn</span>
          </button>
          <button type="button" onClick={onToggle} className="rounded-lg p-1 text-[#68736b] hover:bg-black/5 cursor-pointer" aria-label="Close map">
            <X size={14} />
          </button>
        </div>
      </div>
      <div
        onPointerDown={walkToMapClick}
        className="relative mt-2 aspect-[1.2] overflow-hidden rounded-xl border border-black/10 bg-[#e8e2d6] cursor-crosshair"
      >
        {OFFICE_ROOMS.map((room) => {
          const left = ((room.bounds.minX - OFFICE_BOUNDS.minX) / totalW) * 100;
          const top = ((room.bounds.minZ - OFFICE_BOUNDS.minZ) / totalH) * 100;
          const width = ((room.bounds.maxX - room.bounds.minX) / totalW) * 100;
          const height = ((room.bounds.maxZ - room.bounds.minZ) / totalH) * 100;
          const count = Object.values(remotePlayers).filter((remote) => remote.roomId === room.id).length + (player.roomId === room.id ? 1 : 0);
          return (
            <button
              type="button"
              key={room.id}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => jump(room)}
              aria-label={`Walk to ${room.name}`}
              className="absolute overflow-hidden border border-white/45 text-left transition hover:brightness-110 cursor-pointer"
              style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, background: room.color }}
              title={`${room.name}: ${room.description}`}
            >
              <span className="absolute left-1 top-1 max-w-[calc(100%-6px)] truncate text-[7px] font-bold uppercase tracking-wide text-white/85">
                {room.shortName}
              </span>
              {count > 0 && (
                <span className="absolute bottom-1 right-1 rounded-full bg-white/90 px-1 text-[7px] font-extrabold text-[#173f2b]">
                  {count}
                </span>
              )}
            </button>
          );
        })}
        <span
          className="pointer-events-none absolute z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#ff8a4c] shadow"
          style={{ left: mapX(player.x), top: mapY(player.z) }}
        />
        {Object.values(remotePlayers).map((remote) => (
          <span
            key={remote.id}
            className="pointer-events-none absolute z-10 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white shadow"
            style={{ left: mapX(remote.x), top: mapY(remote.z), background: remote.color }}
          />
        ))}
      </div>
      <p className="mt-2 text-[10px] leading-4 text-[#68736b]">Click a room to navigate there automatically.</p>
    </section>
  );
}

function DashboardView({
  view,
  tasks,
  moveTask,
  addTask,
  workspaceId,
  workspaceRole,
  displayName,
  workspaceName,
  onNavigate,
  selectedProjectId,
  onSelectProject,
  selectedDmPeer,
}: {
  view: Exclude<View, "office">;
  tasks: ReturnType<typeof useWorkspaceData>["tasks"];
  moveTask: ReturnType<typeof useWorkspaceData>["moveTask"];
  addTask: ReturnType<typeof useWorkspaceData>["addTask"];
  workspaceId: string;
  workspaceRole: WorkspaceSummary["role"];
  displayName: string;
  workspaceName: string;
  onNavigate: (view: View) => void;
  selectedProjectId: string | null;
  onSelectProject: (projectId: string) => void;
  selectedDmPeer?: { id: string; name: string } | null;
}) {
  if (view === "projects") return <div className="h-full overflow-auto"><ProjectsView onSelectProject={onSelectProject} /></div>;
  if (view === "tasks") return <div className="h-full overflow-auto"><KanbanView key={selectedProjectId || "all"} initialProjectId={selectedProjectId} /></div>;
  if (view === "goals") return <div className="h-full overflow-auto"><GoalsView workspaceId={workspaceId} /></div>;
  if (view === "analytics") return <div className="h-full overflow-auto"><AnalyticsView workspaceId={workspaceId} /></div>;
  if (view === "meetings") return <div className="h-full overflow-auto"><MeetingsView workspaceId={workspaceId} /></div>;
  if (view === "files") return <div className="h-full overflow-auto"><DocumentsView workspaceId={workspaceId} /></div>;
  if (view === "chat") return <div className="h-full overflow-hidden"><ChatView workspaceId={workspaceId} displayName={displayName} initialDmPeer={selectedDmPeer} /></div>;
  if (view === "whiteboard") return <div className="h-full overflow-auto"><div className="mx-auto max-w-6xl space-y-5 p-4 md:p-7"><div><div className="text-xs font-bold tracking-[.18em] text-[#4b7a5e]">LIVE CANVAS</div><h2 className="mt-2 text-3xl font-bold">Whiteboard</h2><p className="mt-1 text-sm text-[#68736b]">Sketch, arrange ideas, and merge teammates’ changes in real time.</p></div><WhiteboardPanel workspaceId={workspaceId} /></div></div>;
  if (view === "activity") return <div className="h-full overflow-auto"><ActivityView workspaceId={workspaceId} /></div>;
  if (view === "design") return <div className="h-full overflow-auto"><OfficeDesignView workspaceId={workspaceId} canEdit={workspaceRole === "owner" || workspaceRole === "admin"} /></div>;
  if (view === "billing") return <div className="h-full overflow-auto"><BillingView workspaceId={workspaceId} canManage={workspaceRole === "owner" || workspaceRole === "admin"} /></div>;
  if (view === "integrations") return <div className="h-full overflow-auto"><IntegrationsView workspaceId={workspaceId} canManage={workspaceRole === "owner" || workspaceRole === "admin"} /></div>;
  if (view === "team") return <div className="h-full overflow-auto"><TeamView workspaceId={workspaceId} /></div>;
  return <div className="h-full overflow-auto p-4 md:p-7"><Overview view={view} tasks={tasks} moveTask={moveTask} addTask={addTask} displayName={displayName} workspaceName={workspaceName} onNavigate={onNavigate} /></div>;
}

function Overview({ view, tasks, moveTask, addTask, displayName, workspaceName, onNavigate }: { view: Exclude<View, "office" | "projects" | "tasks">; tasks: ReturnType<typeof useWorkspaceData>["tasks"]; moveTask: ReturnType<typeof useWorkspaceData>["moveTask"]; addTask: ReturnType<typeof useWorkspaceData>["addTask"]; displayName: string; workspaceName: string; onNavigate: (view: View) => void }) {
  const { workspaceId, projects } = useWorkspaceRecords();
  const onlineCount = useOfficeStore((state) => Object.keys(state.remotePlayers).length + 1);
  const [actionError, setActionError] = useState<string | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickPriority, setQuickPriority] = useState<"High" | "Medium" | "Low">("Medium");
  const [creating, setCreating] = useState(false);
  const [upcomingMeetings, setUpcomingMeetings] = useState<Meeting[]>([]);
  const [activeObjectives, setActiveObjectives] = useState<Objective[]>([]);

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    void Promise.all([fetchMeetings(workspaceId), fetchObjectives(workspaceId)])
      .then(([meetings, objectives]) => {
        if (!active) return;
        const now = Date.now();
        setUpcomingMeetings(meetings.filter((m) => new Date(m.endsAt).getTime() >= now).slice(0, 3));
        setActiveObjectives(objectives.filter((o) => o.status !== "completed").slice(0, 3));
      })
      .catch(() => {
        // Non-blocking overview preview
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const weekEndIso = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const dueThisWeek = tasks.filter(
    (task) => task.status !== "Done" && /^\d{4}-\d{2}-\d{2}$/.test(task.due) && task.due >= todayIso && task.due <= weekEndIso
  ).length;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = displayName.trim().split(/\s+/)[0] || "there";
  const openTasks = tasks.filter((task) => task.status !== "Done");
  const doneCount = tasks.length - openTasks.length;
  const pct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

  const submitQuickTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || creating) return;
    setCreating(true);
    setActionError(null);
    try {
      await addTask({ title: quickTitle.trim(), priority: quickPriority, project: projects[0]?.name || "General", status: "Todo", due: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10) });
      setQuickTitle("");
      setQuickOpen(false);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not create task");
    } finally {
      setCreating(false);
    }
  };

  return <div className="mx-auto max-w-6xl">
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="eyebrow mb-3">{workspaceName} · Daily brief</div>
        <h2 className="text-3xl font-extrabold tracking-[-.045em] md:text-[2.5rem]">{greeting}, {firstName}.</h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-[#68736b] md:text-base">Your workspace is moving. Here’s what deserves attention next.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => onNavigate("office")}><DoorOpen size={16} /> Back to office</Button>
        <Button type="button" onClick={() => setQuickOpen(true)}><Plus size={17} /> Create new</Button>
      </div>
    </div>
    {actionError && <div role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{actionError}</div>}
    <div className="grid gap-4 md:grid-cols-3"><Metric label="Active projects" value={String(projects.filter((project) => project.status === "active").length)} note="In this workspace" color="#c8f560" /><Metric label="Open tasks" value={String(openTasks.length)} note={`${dueThisWeek} due this week`} color="#ffc98b" /><Metric label="Team availability" value={String(onlineCount)} note="Connected to this office" color="#9dd8c1" /></div>
    <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_.8fr]">
      <section className="surface-card rounded-[24px] p-5 md:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div><div className="eyebrow">Focus queue</div><h3 className="mt-1 font-bold">Priority work</h3></div>
          <Button type="button" variant="ghost" size="sm" onClick={() => onNavigate("tasks")}>View all</Button>
        </div>
        <div className="space-y-2">
          {openTasks.slice(0, 4).map((task) => (
            <div key={task.id} className="group flex items-center gap-3 rounded-2xl border border-black/[.055] bg-white/65 p-3 transition hover:border-black/10 hover:bg-white hover:shadow-sm">
              <button type="button" className="h-5 w-5 shrink-0 rounded-md border-2 border-black/15 transition group-hover:border-[#397455] cursor-pointer" aria-label={`Complete ${task.title}`} onClick={() => { void moveTask(task.id, "Done").catch((error) => setActionError(error instanceof Error ? error.message : "Could not complete task")); }} />
              <button type="button" className="min-w-0 flex-1 text-left cursor-pointer" onClick={() => onNavigate("tasks")}>
                <div className="truncate text-sm font-semibold">{task.title}</div>
                <div className="mt-0.5 text-xs text-[#68736b]">{task.project} · {task.due}</div>
              </button>
              <Badge className={task.priority === "High" ? "bg-[#ffe0d1] text-[#8a3d24]" : "bg-black/5 text-[#68736b]"}>{task.priority}</Badge>
            </div>
          ))}
          {openTasks.length === 0 && (
            <div className="rounded-2xl border border-dashed border-black/10 bg-white/50 p-6 text-center text-sm text-[#68736b]">
              All caught up! Add a new task or launch the AI Copilot to plan the next sprint.
            </div>
          )}
        </div>
      </section>
      <section className="surface-card flex flex-col justify-between rounded-[24px] p-5">
        <div>
          <div className="eyebrow">Workspace execution</div>
          <h3 className="mt-3 font-bold">Shared task progress</h3>
          <div className="mt-5 flex items-baseline justify-between">
            <div className="text-4xl font-bold">{doneCount} / {tasks.length}</div>
            <span className="rounded-full bg-[#e5f3e7] px-2.5 py-0.5 text-xs font-bold text-[#276141]">{pct}%</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/[.06]">
            <div className="h-full rounded-full bg-[#173f2b] transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-3 text-sm text-[#68736b]">Tasks completed in {workspaceName}. Changes from your teammates refresh automatically.</p>
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-black/[.06] pt-4">
          <Button type="button" variant="outline" size="sm" onClick={() => onNavigate("projects")}>Projects</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onNavigate("goals")}>Goals</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onNavigate("whiteboard")}>Whiteboard</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onNavigate("files")}>Files</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onNavigate("analytics")}>Analytics</Button>
        </div>
      </section>
    </div>
    <div className="mt-4 grid gap-4 md:grid-cols-2">
      <section className="surface-card rounded-[24px] p-5 md:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div><div className="eyebrow">Schedule</div><h3 className="mt-1 font-bold">Upcoming meetings</h3></div>
          <Button type="button" variant="ghost" size="sm" onClick={() => onNavigate("meetings")}>View all</Button>
        </div>
        {upcomingMeetings.length > 0 ? (
          <div className="space-y-2.5">
            {upcomingMeetings.map((meeting) => (
              <div key={meeting.id} className="flex items-center justify-between gap-3 rounded-2xl border border-black/[.055] bg-white/75 p-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{meeting.title}</div>
                  <div className="mt-0.5 text-xs text-[#68736b]">
                    {new Date(meeting.startsAt).toLocaleDateString()} · {new Date(meeting.startsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => useOfficeStore.getState().openPanel("meeting")}>Huddle</Button>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-black/10 bg-white/50 p-5 text-center text-xs text-[#68736b]">
            No upcoming meetings scheduled. <button type="button" className="font-semibold text-[#173f2b] underline" onClick={() => onNavigate("meetings")}>Schedule one</button>
          </div>
        )}
      </section>
      <section className="surface-card rounded-[24px] p-5 md:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div><div className="eyebrow">Alignment</div><h3 className="mt-1 font-bold">Active goals (OKRs)</h3></div>
          <Button type="button" variant="ghost" size="sm" onClick={() => onNavigate("goals")}>View all</Button>
        </div>
        {activeObjectives.length > 0 ? (
          <div className="space-y-3">
            {activeObjectives.map((obj) => {
              const objPct = obj.keyResults.length
                ? Math.round(
                    (obj.keyResults.reduce(
                      (sum, kr) => sum + Math.max(0, Math.min(1, (kr.currentValue - kr.startValue) / Math.max(1, kr.targetValue - kr.startValue))),
                      0,
                    ) /
                      obj.keyResults.length) *
                      100,
                  )
                : 0;
              return (
                <button
                  key={obj.id}
                  type="button"
                  onClick={() => onNavigate("goals")}
                  className="w-full rounded-2xl border border-black/[.055] bg-white/75 p-3 text-left transition hover:border-black/15 hover:bg-white cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{obj.title}</span>
                    <span className="text-xs font-bold tabular-nums text-[#315e45]">{objPct}%</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[.06]">
                    <div className="h-full rounded-full bg-[#173f2b]" style={{ width: `${objPct}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-black/10 bg-white/50 p-5 text-center text-xs text-[#68736b]">
            No active objectives yet. <button type="button" className="font-semibold text-[#173f2b] underline" onClick={() => onNavigate("goals")}>Set company goals</button>
          </div>
        )}
      </section>
    </div>
    {view !== "overview" && <div className="mt-4 rounded-[24px] border border-dashed border-black/15 bg-white/45 p-10 text-center"><h3 className="font-bold capitalize">{view} workspace</h3><p className="mt-2 text-sm text-[#68736b]">This view is wired into the shared application shell and ready for Supabase data.</p></div>}
    <Dialog open={quickOpen} title="Quick create" onClose={() => setQuickOpen(false)}>
      <form onSubmit={(e) => void submitQuickTask(e)} className="space-y-4">
        <div>
          <label htmlFor="overview-quick-title" className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">Quick Task Title</label>
          <input id="overview-quick-title" autoFocus required value={quickTitle} onChange={(e) => setQuickTitle(e.target.value)} placeholder="e.g. Ship onboarding video walkthrough" className="input mt-1.5" />
        </div>
        <div>
          <label htmlFor="overview-quick-priority" className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">Priority</label>
          <select id="overview-quick-priority" value={quickPriority} onChange={(e) => setQuickPriority(e.target.value as "High" | "Medium" | "Low")} className="input mt-1.5">
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/10">
          <div className="flex gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => { setQuickOpen(false); onNavigate("projects"); }}>New Project</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => { setQuickOpen(false); onNavigate("meetings"); }}>Schedule Meeting</Button>
          </div>
          <Button type="submit" disabled={creating || !quickTitle.trim()}>
            {creating ? <Loader2 className="animate-spin" size={16} /> : <Plus size={16} />} Add Task
          </Button>
        </div>
      </form>
    </Dialog>
  </div>;
}

function Metric({ label, value, note, color }: { label: string; value: string; note: string; color: string }) { return <div className="surface-card group rounded-[24px] p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_40px_rgba(16,31,23,.08)]"><div className="flex items-center justify-between text-sm font-medium text-[#68736b]"><span>{label}</span><span className="h-2.5 w-2.5 rounded-full shadow-[0_0_0_5px_rgba(0,0,0,.025)]" style={{ background: color }} /></div><div className="mt-4 text-4xl font-extrabold tracking-[-.06em]">{value}</div><div className="mt-1 text-xs font-medium text-[#7b867e]">{note}</div></div>; }

function QuickStartDialog({ open, onClose, onNavigate }: { open: boolean; onClose: () => void; onNavigate: (view: View) => void }) {
  return <Dialog open={open} title="Make yourself at home" onClose={onClose}>
    <div className="rounded-[22px] bg-[#173f2b] p-5 text-white">
      <div className="flex items-start gap-4"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#c8f560] text-[#173f2b]"><Command size={22} /></div><div><h3 className="font-bold">CrewVilla keeps work and presence in one place</h3><p className="mt-1 text-sm leading-6 text-white/65">Move through the office, find your priorities, and start collaborating without hunting through menus.</p></div></div>
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <section className="rounded-2xl border border-black/[.07] bg-white p-4"><div className="flex items-center gap-2 font-bold"><DoorOpen size={17} className="text-[#397455]" /> Explore the office</div><p className="mt-2 text-sm leading-6 text-[#68736b]">Use WASD or arrow keys, click the floor to walk, and press E near an object to interact.</p></section>
      <section className="rounded-2xl border border-black/[.07] bg-white p-4"><div className="flex items-center gap-2 font-bold"><Headphones size={17} className="text-[#397455]" /> Talk when you choose</div><p className="mt-2 text-sm leading-6 text-[#68736b]">Huddles and proximity audio are opt-in. CrewVilla asks before using your microphone or camera.</p></section>
      <section className="rounded-2xl border border-black/[.07] bg-white p-4"><div className="flex items-center gap-2 font-bold"><Search size={17} className="text-[#397455]" /> Jump anywhere</div><p className="mt-2 text-sm leading-6 text-[#68736b]">Open workspace search with <kbd className="rounded-md bg-black/5 px-1.5 py-0.5 text-xs">⌘ K</kbd> or use the search button on any screen.</p></section>
      <section className="rounded-2xl border border-black/[.07] bg-white p-4"><div className="flex items-center gap-2 font-bold"><Users size={17} className="text-[#397455]" /> Know who is around</div><p className="mt-2 text-sm leading-6 text-[#68736b]">Open the people panel to see availability. Set your own status from the top bar.</p></section>
    </div>
    <div className="mt-4 rounded-2xl bg-[#edf3e7] p-4">
      <div className="text-xs font-bold uppercase tracking-[.15em] text-[#4b7a5e]">Office shortcuts</div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm sm:grid-cols-4">
        <Shortcut keys="WASD" label="Move" />
        <Shortcut keys="Shift" label="Sprint" />
        <Shortcut keys="E / X" label="Interact" />
        <Shortcut keys="F" label="Sit / stand" />
        <Shortcut keys="V" label="Camera view" />
        <Shortcut keys="G" label="Ghost pass" />
        <Shortcut keys="Z" label="Emotes / dance" />
        <Shortcut keys="C" label="Quick chat" />
        <Shortcut keys="⌘ U" label="Quiet mode" />
        <Shortcut keys="⌘ K" label="Command bar" />
        <Shortcut keys="P / A" label="Draw / Arrow" />
        <Shortcut keys="⌘ Z" label="Board undo" />
      </div>
    </div>
    <div className="mt-5 flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={() => onNavigate("team")}><Users size={17} /> View team</Button><Button onClick={() => onNavigate("tasks")}><CheckSquare2 size={17} /> Open my tasks</Button></div>
  </Dialog>;
}

function Shortcut({ keys, label }: { keys: string; label: string }) {
  return <div className="flex items-center gap-2"><kbd className="min-w-8 rounded-lg border border-black/10 bg-white px-2 py-1 text-center text-xs font-bold shadow-sm">{keys}</kbd><span className="text-[#59665e]">{label}</span></div>;
}

function FeatureDialog({ kind, onClose, tasks, moveTask, addTask, huddle, workspaceId, workspaceName, canEdit }: { kind: ReturnType<typeof useOfficeStore.getState>["activePanel"]; onClose: () => void; tasks: ReturnType<typeof useWorkspaceData>["tasks"]; moveTask: ReturnType<typeof useWorkspaceData>["moveTask"]; addTask: ReturnType<typeof useWorkspaceData>["addTask"]; huddle: HuddleController; workspaceId: string; workspaceName: string; canEdit: boolean }) {
  const { loading, error } = useWorkspaceRecords();
  if (!kind) return null;
  if (kind === "ai_assistant" && (loading || error)) return <Dialog open title="AI Startup Copilot" onClose={onClose}><div role={error ? "alert" : "status"}>{error || "Loading workspace tasks…"}</div></Dialog>;
  if (kind === "projects") return <Dialog open title="Project board" onClose={onClose}><KanbanView /></Dialog>;
  if (kind === "whiteboard") return <Dialog open title="Spatial Whiteboard" onClose={onClose}><WhiteboardPanel workspaceId={workspaceId} /></Dialog>;
  if (kind === "focus") return <Dialog open title="Focus pod" onClose={onClose}><FocusPanel /></Dialog>;
  if (kind === "arcade") return <Dialog open title="Breakroom Arcade Station" size="xl" onClose={onClose}><ArcadePanel /></Dialog>;
  if (kind === "embed") return <Dialog open title="Interactive Web Screen" size="xl" onClose={onClose}><EmbedPanel workspaceId={workspaceId} canEdit={canEdit} /></Dialog>;
  if (kind === "ai_assistant") return <Dialog open title="AI Startup Copilot" size="xl" onClose={onClose}><AIAssistantPanel tasks={tasks} addTask={addTask} workspaceName={workspaceName} /></Dialog>;
  return <Dialog open title="Weekly product pulse" onClose={onClose}><MeetingPanel huddle={huddle} /></Dialog>;
}

function EmbedPanel({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const officeObjects = useOfficeStore((state) => state.officeObjects);
  const activeEmbedObjectId = useOfficeStore((state) => state.activeEmbedObjectId);
  const setOfficeObjects = useOfficeStore((state) => state.setOfficeObjects);
  const updateOfficeObjectEmbedUrlLocal = useOfficeStore((state) => state.updateOfficeObjectEmbedUrl);
  const screenObj =
    officeObjects.find((obj) => obj.id === activeEmbedObjectId) ??
    officeObjects.find((obj) => obj.assetKey === "custom_embed") ??
    null;

  const currentUrl = sanitizeEmbedUrl(screenObj?.interaction?.embedUrl || "") || "";
  const [urlInput, setUrlInput] = useState(currentUrl);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUrlInput(currentUrl);
    setError(null);
  }, [currentUrl, screenObj?.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!screenObj || !canEdit) return;
    const sanitized = sanitizeEmbedUrl(urlInput);
    if (!sanitized) {
      setError("Please enter a valid external https:// URL (e.g. YouTube, Figma, Loom, or Notion).");
      return;
    }
    setSaving(true);
    setError(null);
    const previousUrl = currentUrl;
    updateOfficeObjectEmbedUrlLocal(screenObj.id, sanitized);
    try {
      const persisted = await updateOfficeObjectEmbedUrl(workspaceId, screenObj.id, sanitized);
      setOfficeObjects(persisted);
    } catch (err) {
      updateOfficeObjectEmbedUrlLocal(screenObj.id, previousUrl);
      setError(err instanceof Error ? err.message : "Could not save web screen URL.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {canEdit ? (
        <form onSubmit={(e) => void handleSave(e)} className="flex flex-wrap items-center gap-2 rounded-2xl border border-black/10 bg-[#f7f5ee] p-3">
          <input
            type="url"
            aria-label="Embed screen URL"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=... or Figma / Notion / doc link"
            className="flex-1 min-w-[220px] rounded-xl border border-black/10 bg-white px-3.5 py-2 text-xs text-[#17211b] outline-none focus:border-[#173f2b]"
          />
          <Button type="submit" disabled={saving || !screenObj} className="bg-[#173f2b] text-[#c8f560] hover:bg-[#102f21]">
            {saving ? "Saving…" : "Pin URL to Screen"}
          </Button>
          {currentUrl && (
            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-black/10 bg-white px-3 py-2 text-xs font-semibold text-[#173f2b] hover:bg-black/5"
            >
              Open Tab ↗
            </a>
          )}
          <div className="flex w-full flex-wrap items-center gap-1.5 pt-1 text-[11px]">
            <span className="font-semibold text-[#68736b]">Quick presets:</span>
            {[
              { label: "Excalidraw", url: "https://excalidraw.com" },
              { label: "YouTube Lo-Fi", url: "https://www.youtube.com/watch?v=jfKfPfyJRdk" },
              { label: "MDN Web Docs", url: "https://developer.mozilla.org" },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setUrlInput(preset.url)}
                className="rounded-lg border border-black/10 bg-white px-2.5 py-1 font-medium text-[#173f2b] hover:bg-black/5 cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <span>Only workspace owners and admins can change pinned web screen URLs.</span>
          {currentUrl && (
            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs font-semibold text-[#173f2b] hover:bg-black/5"
            >
              Open Tab ↗
            </a>
          )}
        </div>
      )}
      {error && <p className="rounded-xl bg-red-50 px-3.5 py-2 text-xs text-red-700">{error}</p>}
      {currentUrl ? (
        <div className="overflow-hidden rounded-2xl border border-black/10 bg-[#0d1410]">
          <iframe
            src={currentUrl}
            title="Interactive Web Screen"
            sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
            referrerPolicy="no-referrer"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            className="aspect-video w-full border-0"
          />
        </div>
      ) : (
        <div className="grid aspect-video place-items-center rounded-2xl border border-dashed border-black/15 bg-[#f7f5ee] p-6 text-center">
          <div className="max-w-sm space-y-1.5">
            <div className="text-sm font-bold text-[#17211b]">Pin a live web page or video</div>
            <p className="text-xs text-[#68736b]">
              Paste any HTTPS URL above (such as YouTube, Figma, Loom, or product docs) to embed it directly inside this office screen.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function MeetingPanel({ huddle }: { huddle: HuddleController }) {
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const participants = Object.values(huddle.participants);
  const local = participants.find((participant) => participant.isLocal);
  const waiting = huddle.status === "requesting_permission" || huddle.status === "joining";
  const featured =
    participants.find((participant) => participant.id === pinnedId) ??
    participants.find((participant) => participant.screenSharing) ??
    null;
  const secondary = featured ? participants.filter((participant) => participant.id !== featured.id) : participants;
  return <div>
    <div className="rounded-2xl bg-[#173f2b] p-5 text-white"><div className="flex flex-wrap items-start justify-between gap-4"><div><Badge className="bg-[#c8f560] text-[#173f2b]">TODAY · 3:30 PM</Badge><p className="mt-4 max-w-md text-sm leading-6 text-white/70">Align on launch blockers, review beta readiness, and leave with one owner per open decision.</p></div><div className="flex items-center gap-2 text-xs text-white/60"><Wifi size={15} /> Peer-to-peer huddle</div></div></div>
    {huddle.status === "idle" || huddle.status === "error" ? <div className="mt-5 rounded-2xl border border-black/[.08] bg-white p-5"><h3 className="font-bold">Choose how to join</h3><p className="mt-2 text-sm leading-6 text-[#68736b]">Your browser will ask before CrewVilla accesses a microphone or camera. Nothing starts automatically.</p>{huddle.error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{huddle.error}</p>}<div className="mt-5 flex flex-wrap gap-2"><Button onClick={() => void huddle.join(true)}><Video size={17} /> Join with camera</Button><Button variant="outline" onClick={() => void huddle.join(false)}><Mic size={17} /> Audio only</Button></div></div> : null}
    {waiting && <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#eef4ea] p-5 text-sm text-[#315e45]"><Loader2 className="animate-spin" size={18} /> Waiting for media permission…</div>}
    {huddle.screenShareError && <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">{huddle.screenShareError}</div>}
    {huddle.status === "connected" && <>
      {featured && (
        <div className="mt-5">
          <VideoTile
            participant={featured}
            pinned
            onTogglePin={() => setPinnedId((current) => (current === featured.id ? null : featured.id))}
          />
        </div>
      )}
      {secondary.length > 0 && (
        <div className={`mt-4 grid gap-3 ${featured ? "grid-cols-2 sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {secondary.map((participant) => (
            <VideoTile
              key={participant.id}
              participant={participant}
              pinned={false}
              onTogglePin={() => setPinnedId(participant.id)}
            />
          ))}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2"><Button variant={local?.microphoneEnabled ? "solid" : "outline"} size="icon" onClick={huddle.toggleMicrophone} aria-label={local?.microphoneEnabled ? "Mute microphone" : "Unmute microphone"}>{local?.microphoneEnabled ? <Mic size={18} /> : <MicOff size={18} />}</Button><Button variant={local?.cameraEnabled ? "solid" : "outline"} size="icon" onClick={huddle.toggleCamera} aria-label={local?.cameraEnabled ? "Turn camera off" : "Turn camera on"}>{local?.cameraEnabled ? <Video size={18} /> : <VideoOff size={18} />}</Button><Button variant={local?.screenSharing ? "solid" : "outline"} onClick={() => void huddle.toggleScreenShare()} aria-label={local?.screenSharing ? "Stop sharing screen" : "Share screen"}><MonitorUp size={17} /> {local?.screenSharing ? "Stop sharing" : "Share screen"}</Button><Button className="ml-auto bg-[#b64b3e] hover:bg-[#9f3f34]" onClick={() => void huddle.leave()}><PhoneOff size={17} /> Leave huddle</Button></div></>}
  </div>;
}

function ProximityAudioMixer({ participants }: { participants: CallParticipant[] }) {
  return (
    <div className="sr-only" aria-hidden="true">
      {participants.filter((p) => !p.isLocal).map((participant) => (
        <RemoteSpatialAudio key={participant.id} participant={participant} />
      ))}
    </div>
  );
}

function RemoteSpatialAudio({ participant }: { participant: CallParticipant }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const localPlayer = useOfficeStore((state) => state.player);
  const remotePlayer = useOfficeStore((state) => state.remotePlayers[participant.id]);
  const inSpotlight = useOfficeStore((state) => state.inSpotlight);
  const isQuietMode = useOfficeStore((state) => state.isQuietMode);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.srcObject = participant.stream;
    void applySpeakerDevice(el);
    const onDeviceChange = () => void applySpeakerDevice(el);
    window.addEventListener(MEDIA_DEVICES_CHANGED_EVENT, onDeviceChange);
    return () => window.removeEventListener(MEDIA_DEVICES_CHANGED_EVENT, onDeviceChange);
  }, [participant.stream]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const remoteSpotlight = remotePlayer ? isAtSpotlight(remotePlayer.x, remotePlayer.z) : false;
    const spotlight = inSpotlight || remoteSpotlight;
    const distance = remotePlayer ? Math.hypot(remotePlayer.x - localPlayer.x, remotePlayer.z - localPlayer.z) : 0;
    const maxRadius = isQuietMode ? 1.65 : 4.4;
    el.volume = remotePlayer ? computeSpatialGain(distance, maxRadius, spotlight) : 1;
  }, [inSpotlight, isQuietMode, localPlayer.x, localPlayer.z, remotePlayer]);

  return <audio ref={audioRef} autoPlay playsInline />;
}

function VideoTile({
  participant,
  pinned = false,
  onTogglePin,
}: {
  participant: CallParticipant;
  pinned?: boolean;
  onTogglePin?: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const speaking = useSpeakingIndicator(participant.stream, participant.microphoneEnabled);
  const localPlayer = useOfficeStore((state) => state.player);
  const remotePlayer = useOfficeStore((state) => state.remotePlayers[participant.id]);
  const inSpotlight = useOfficeStore((state) => state.inSpotlight);
  const isQuietMode = useOfficeStore((state) => state.isQuietMode);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.srcObject = participant.stream;
    if (!participant.isLocal) {
      void applySpeakerDevice(el);
      const onDeviceChange = () => void applySpeakerDevice(el);
      window.addEventListener(MEDIA_DEVICES_CHANGED_EVENT, onDeviceChange);
      return () => window.removeEventListener(MEDIA_DEVICES_CHANGED_EVENT, onDeviceChange);
    }
  }, [participant.isLocal, participant.stream]);

  useEffect(() => {
    const el = video.current;
    if (!el || participant.isLocal) return;
    const remoteSpotlight = remotePlayer ? isAtSpotlight(remotePlayer.x, remotePlayer.z) : false;
    const spotlight = inSpotlight || remoteSpotlight;
    const distance = remotePlayer ? Math.hypot(remotePlayer.x - localPlayer.x, remotePlayer.z - localPlayer.z) : 0;
    const maxRadius = isQuietMode ? 1.65 : 4.4;
    el.volume = remotePlayer ? computeSpatialGain(distance, maxRadius, spotlight) : 1;
  }, [inSpotlight, isQuietMode, localPlayer.x, localPlayer.z, participant.isLocal, remotePlayer]);

  return <article className={`relative aspect-video overflow-hidden rounded-2xl bg-[#1d3027] text-white ring-2 transition ${speaking ? "ring-[#c8f560]" : "ring-transparent"}`}><video ref={video} autoPlay playsInline muted={participant.isLocal} className={`h-full w-full object-cover ${participant.isLocal && !participant.screenSharing ? "-scale-x-100" : ""}`} />{!participant.cameraEnabled && !participant.screenSharing && <div className="absolute inset-0 grid place-items-center"><div className="grid h-16 w-16 place-items-center rounded-full bg-[#c8f560] text-xl font-bold text-[#173f2b]">{participant.name.slice(0, 2).toUpperCase()}</div></div>}{participant.screenSharing && <span className="absolute left-3 top-3 rounded-full bg-[#c8f560] px-2.5 py-1 text-[10px] font-bold text-[#173f2b]">PRESENTING</span>}{onTogglePin && (<button type="button" onClick={onTogglePin} aria-label={pinned ? `Unpin ${participant.name}` : `Pin ${participant.name}`} title={pinned ? "Unpin stage" : "Pin to stage"} className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-lg bg-black/50 text-white/85 hover:bg-black/75 cursor-pointer">{pinned ? <Minimize2 size={13} /> : <Maximize2 size={13} />}</button>)}<div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent p-3 pt-8"><span className="text-sm font-semibold">{participant.name}</span><div className="flex items-center gap-1.5">{speaking && <span className="text-[10px] font-bold text-[#c8f560]">Speaking</span>}{participant.connectionState === "connecting" && <Loader2 className="animate-spin" size={14} />}{participant.microphoneEnabled ? <Mic size={14} /> : <MicOff size={14} />}</div></div></article>;
}

function useSpeakingIndicator(stream: MediaStream | null, enabled: boolean) {
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => {
    if (!stream || !enabled || stream.getAudioTracks().length === 0) { setSpeaking(false); return; }
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) { setSpeaking(false); return; }
    let context: AudioContext;
    let source: MediaStreamAudioSourceNode;
    try {
      context = new AudioContextClass();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      source = context.createMediaStreamSource(stream);
      source.connect(analyser);
      const values = new Uint8Array(analyser.frequencyBinCount);
      let frame = 0;
      let last = 0;
      const sample = (time: number) => {
        if (time - last > 120) {
          analyser.getByteFrequencyData(values);
          const average = values.reduce((sum, value) => sum + value, 0) / values.length;
          setSpeaking(average > 18);
          last = time;
        }
        frame = requestAnimationFrame(sample);
      };
      frame = requestAnimationFrame(sample);
      return () => { cancelAnimationFrame(frame); try { source.disconnect(); } catch { /* ignore */ } void context.close().catch(() => {}); };
    } catch {
      setSpeaking(false);
      return;
    }
  }, [enabled, stream]);
  return speaking;
}

function FocusPanel() {
  const durationMinutes = useOfficeStore((state) => state.focusDurationMinutes);
  const secondsLeft = useOfficeStore((state) => state.focusSecondsLeft);
  const running = useOfficeStore((state) => state.focusRunning);
  const statusMode = useOfficeStore((state) => state.focusStatusMode);
  const setFocusDuration = useOfficeStore((state) => state.setFocusDuration);
  const setFocusStatusMode = useOfficeStore((state) => state.setFocusStatusMode);
  const startFocusTimer = useOfficeStore((state) => state.startFocusTimer);
  const pauseFocusTimer = useOfficeStore((state) => state.pauseFocusTimer);
  const resetFocusTimer = useOfficeStore((state) => state.resetFocusTimer);

  const selectPreset = (mins: number) => {
    setFocusDuration(mins);
  };

  const toggleRun = () => {
    if (running) pauseFocusTimer();
    else startFocusTimer();
    playSlideClick();
  };

  const reset = () => {
    resetFocusTimer();
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const totalSeconds = durationMinutes * 60;
  const pct = totalSeconds > 0 ? ((totalSeconds - secondsLeft) / totalSeconds) * 100 : 0;

  return (
    <div className="text-center">
      <div className="mb-3 flex justify-center gap-1.5">
        {[25, 15, 5].map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={durationMinutes === m}
            onClick={() => selectPreset(m)}
            className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
              durationMinutes === m ? "bg-[#173f2b] text-[#c8f560]" : "bg-black/5 text-[#68736b] hover:bg-black/10"
            }`}
          >
            {m}m
          </button>
        ))}
      </div>
      <div className="mb-4 flex justify-center gap-1.5">
        <button
          type="button"
          aria-pressed={statusMode === "focus"}
          onClick={() => setFocusStatusMode("focus")}
          className={`rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
            statusMode === "focus" ? "bg-amber-100 text-amber-900 border border-amber-300" : "bg-black/5 text-[#68736b] hover:bg-black/10"
          }`}
        >
          Status: Focusing
        </button>
        <button
          type="button"
          aria-pressed={statusMode === "do_not_disturb"}
          onClick={() => setFocusStatusMode("do_not_disturb")}
          className={`rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
            statusMode === "do_not_disturb" ? "bg-red-100 text-red-900 border border-red-300" : "bg-black/5 text-[#68736b] hover:bg-black/10"
          }`}
        >
          Do Not Disturb (Mute Audio)
        </button>
      </div>
      <div
        className="mx-auto grid h-40 w-40 place-items-center rounded-full p-2.5 transition-all"
        style={{
          background: `conic-gradient(#173f2b ${pct}%, #e6eadf ${pct}%)`,
        }}
      >
        <div className="grid h-full w-full place-items-center rounded-full bg-[#fffdf7] text-3xl font-extrabold tabular-nums text-[#173f2b]">
          {mins}:{secs}
        </div>
      </div>
      <h3 className="mt-5 text-lg font-bold">{running ? "Deep focus in progress" : secondsLeft === 0 ? "Focus block complete!" : "Protect one block of attention"}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#68736b]">
        {running
          ? statusMode === "do_not_disturb"
            ? "Your status is Do Not Disturb (proximity audio & rings muted) — timer keeps running if you close this panel."
            : "Your office presence is set to Focusing — timer keeps running in the top HUD if you close this panel."
          : "Start a timed focus sprint and keep working anywhere in the office while the countdown runs."}
      </p>
      <div className="mt-5 flex justify-center gap-2">
        <Button type="button" onClick={toggleRun}>
          {running ? <><Pause size={16} /> Pause</> : <><Play size={16} /> {secondsLeft < totalSeconds && secondsLeft > 0 ? "Resume" : "Start focus session"}</>}
        </Button>
        <Button type="button" variant="outline" onClick={reset} aria-label="Reset timer">
          <RotateCcw size={16} />
        </Button>
      </div>
    </div>
  );
}
