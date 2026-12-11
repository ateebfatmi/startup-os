"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MonitorPlay, Square, ChevronLeft, ChevronRight, Maximize2, Radio,
  GitPullRequest, GitMerge, Check, Clock,
  Lock, Globe, Bell, Volume2, VolumeX, Ghost, X, Navigation
} from "lucide-react";
import { useOfficeStore } from "./store";
import { startScreenShare, stopScreenShare } from "./screen-share";
import { isSfxMuted, playChime, playCoffeeSound, playSlideClick, setSfxMuted } from "./audio";
import { OFFICE_ROOMS } from "./office-data";
import { useWorkspaceData } from "@/features/workspace/use-workspace-data";
import { hasSupabaseConfig } from "@/lib/supabase/client";
import { isUuid } from "@/features/workspace/workspace-service";

export function SpatialOverlays({ displayName }: { displayName: string }) {
  const playerRoomId = useOfficeStore((state) => state.player.roomId);
  const inPhoneBooth = useOfficeStore((state) => state.player.inPhoneBooth ?? false);
  const inSpotlight = useOfficeStore((state) => state.inSpotlight);
  const isScreenSharing = useOfficeStore((state) => state.isScreenSharing);
  const screenShareError = useOfficeStore((state) => state.screenShareError);
  const setScreenShareError = useOfficeStore((state) => state.setScreenShareError);
  const presenterName = useOfficeStore((state) => state.presenterName);
  const boardroomSlide = useOfficeStore((state) => state.boardroomSlide);
  const nextBoardroomSlide = useOfficeStore((state) => state.nextBoardroomSlide);
  const prevBoardroomSlide = useOfficeStore((state) => state.prevBoardroomSlide);
  const triggerEmote = useOfficeStore((state) => state.triggerEmote);
  const nearbyAction = useOfficeStore((state) => state.nearbyAction);
  const openPanel = useOfficeStore((state) => state.openPanel);
  const openAITeammate = useOfficeStore((state) => state.openAITeammate);
  const setIsCaffeinated = useOfficeStore((state) => state.setIsCaffeinated);
  const toggleLofi = useOfficeStore((state) => state.toggleLofi);

  const isGhost = useOfficeStore((state) => state.isGhost);
  const isDancing = useOfficeStore((state) => state.isDancing);
  const isQuietMode = useOfficeStore((state) => state.isQuietMode);
  const avatarStatus = useOfficeStore((state) => state.avatarStatus);
  const focusRunning = useOfficeStore((state) => state.focusRunning);
  const focusSecondsLeft = useOfficeStore((state) => state.focusSecondsLeft);
  const focusDurationMinutes = useOfficeStore((state) => state.focusDurationMinutes);
  const pauseFocusTimer = useOfficeStore((state) => state.pauseFocusTimer);
  const startFocusTimer = useOfficeStore((state) => state.startFocusTimer);
  const tickFocusTimer = useOfficeStore((state) => state.tickFocusTimer);
  const toggleQuietMode = useOfficeStore((state) => state.toggleQuietMode);
  const [sfxMuted, setSfxMutedState] = useState(false);

  useEffect(() => {
    setSfxMutedState(isSfxMuted());
  }, []);

  useEffect(() => {
    if (!focusRunning) return;
    const interval = window.setInterval(() => {
      if (tickFocusTimer(Date.now())) {
        playChime();
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [focusRunning, tickFocusTimer]);
  const incomingRings = useOfficeStore((state) => state.incomingRings);
  const dismissRing = useOfficeStore((state) => state.dismissRing);
  const setClickTarget = useOfficeStore((state) => state.setClickTarget);
  const followingPlayerId = useOfficeStore((state) => state.followingPlayerId);
  const setFollowingPlayerId = useOfficeStore((state) => state.setFollowingPlayerId);

  const [showEmoteWheel, setShowEmoteWheel] = useState(false);
  const [showPRModal, setShowPRModal] = useState(false);
  const [showFullscreenTV, setShowFullscreenTV] = useState(false);
  const activeWorkspaceId = useOfficeStore((state) => state.activeWorkspaceId);
  const connectionState = useOfficeStore((state) => state.connectionState);
  const transportLabel = useOfficeStore((state) => state.transportLabel);
  const remotePlayerCount = useOfficeStore((state) => Object.keys(state.remotePlayers).length);
  const { tasks, moveTask } = useWorkspaceData();
  const [mergedPRs, setMergedPRs] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(`crewvilla-merged-prs:${activeWorkspaceId || "demo"}`);
      const parsed = saved ? (JSON.parse(saved) as unknown) : [];
      setMergedPRs(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []);
    } catch {
      setMergedPRs([]);
    }
  }, [activeWorkspaceId]);

  // Gather.town Spatial Room & Audio Perimeter Detection (Optimized with room boundaries)
  const currentRoom = useMemo(() => OFFICE_ROOMS.find((r) => r.id === playerRoomId), [playerRoomId]);
  const isPrivateSpace = inPhoneBooth || (currentRoom ? ["conference-room", "founder-cabin", "manager-cabin", "project-room", "server-room"].includes(currentRoom.id) : false);

  // Check proximity to Conference Room
  const inBoardroom = currentRoom?.id === "conference-room";

  const executeInteraction = useCallback(() => {
    if (!nearbyAction) return;
    if (nearbyAction.teammateId) {
      playChime();
      openAITeammate(nearbyAction.teammateId);
    } else if (nearbyAction.special === "elevator_terrace") {
      playChime();
      triggerEmote("✨");
      useOfficeStore.getState().setPlayerTransform(4.8, 11.5, Math.PI);
      useOfficeStore.getState().setClickTarget(null);
    } else if (nearbyAction.special === "elevator_reception") {
      playChime();
      triggerEmote("✨");
      useOfficeStore.getState().setPlayerTransform(4.8, 6.0, 0);
      useOfficeStore.getState().setClickTarget(null);
    } else if (nearbyAction.special === "espresso") {
      playCoffeeSound();
      setIsCaffeinated(true);
      triggerEmote("☕");
    } else if (nearbyAction.special === "vinyl") {
      playChime();
      toggleLofi();
    } else {
      playChime();
      openPanel(nearbyAction.kind);
    }
  }, [nearbyAction, openAITeammate, openPanel, setIsCaffeinated, toggleLofi, triggerEmote]);

  // Listen for Z key to toggle Emote Wheel, X or E to interact
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowEmoteWheel(false);
        setShowPRModal(false);
        setShowFullscreenTV(false);
        return;
      }
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || targetEl?.isContentEditable) return;
      if (showFullscreenTV) {
        if (e.key === "ArrowRight") {
          nextBoardroomSlide();
          playSlideClick();
          return;
        }
        if (e.key === "ArrowLeft") {
          prevBoardroomSlide();
          playSlideClick();
          return;
        }
      }
      if (e.key.toLowerCase() === "z") {
        setShowEmoteWheel((prev) => !prev);
      }
      if ((e.key.toLowerCase() === "x" || e.key.toLowerCase() === "e") && nearbyAction) {
        executeInteraction();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [executeInteraction, nearbyAction, nextBoardroomSlide, prevBoardroomSlide, showFullscreenTV]);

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

  const handleEmoteClick = (emoji: string) => {
    triggerEmote(emoji);
    playChime();
    setShowEmoteWheel(false);
  };

  const handleMergePR = (prId: string, syncedTaskId?: string) => {
    setMergedPRs((prev) => {
      const next = prev.includes(prId) ? prev : [...prev, prId];
      try {
        window.localStorage.setItem(`crewvilla-merged-prs:${activeWorkspaceId || "demo"}`, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    if (syncedTaskId) {
      void moveTask(syncedTaskId, "Done").catch(() => {});
    }
    playChime();
    triggerEmote("🚀");
  };

  const syncedGithubItems = useMemo(
    () =>
      tasks
        .filter((t) => t.project.toLowerCase() === "github" || /github|\bpr\b/i.test(t.title))
        .map((t) => ({
          id: `gh-${t.id}`,
          taskId: t.id,
          code: t.id.slice(0, 6),
          title: t.title,
          author: `${t.priority} · ${t.due}`,
          branch: t.project,
          isDone: t.status === "Done",
        })),
    [tasks]
  );

  const isDemoPreviewWorkspace = !hasSupabaseConfig || !activeWorkspaceId || !isUuid(activeWorkspaceId);
  const demoPreviewPRs = [
    { id: "101", code: "101", title: "feat: WebRTC proximity audio and screen-share presentation", author: "Engineering", branch: "feat/spatial-media", additions: "+342", deletions: "-18" },
    { id: "102", code: "102", title: "perf: distance attenuation curve and Town Hall spotlight", author: "Audio", branch: "perf/proximity-audio", additions: "+128", deletions: "-42" },
    { id: "103", code: "103", title: "feat: persisted workspace channels, DMs, and desk claims", author: "Product", branch: "feat/realtime-chat", additions: "+410", deletions: "-14" },
  ];

  const completedTaskCount = tasks.filter((t) => t.status === "Done").length;
  const openHighPriorityCount = tasks.filter((t) => t.status !== "Done" && t.priority === "High").length;
  const completionPct = tasks.length > 0 ? Math.round((completedTaskCount / tasks.length) * 100) : 0;

  return (
    <>
      {/* 1. Gather.town Top Audio Perimeter HUD & Stacked Contextual Banners */}
      <div className="pointer-events-none absolute top-16 left-1/2 z-20 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/10 px-4 py-1.5 text-xs shadow-xl backdrop-blur-md transition-all duration-200 select-none bg-[#121c17]/90 text-white">
        {isGhost ? (
          <>
            <span className="flex h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
            <span className="font-bold text-cyan-400 flex items-center gap-1">
              <Ghost size={12} />
              <span>Ghost Mode Active</span>
            </span>
            <span className="text-white/30">·</span>
            <span className="text-[11px] text-white/70">Phasing through obstacles · Audio muted</span>
          </>
        ) : avatarStatus === "do_not_disturb" ? (
          <>
            <span className="flex h-2 w-2 rounded-full bg-red-400" />
            <span className="font-bold text-red-300 flex items-center gap-1">
              <VolumeX size={12} />
              <span>Do Not Disturb</span>
            </span>
            <span className="text-white/30">·</span>
            <span className="text-[11px] text-white/70">Audio &amp; rings muted</span>
          </>
        ) : isQuietMode ? (
          <>
            <span className="flex h-2 w-2 rounded-full bg-amber-400" />
            <span className="font-bold text-amber-400 flex items-center gap-1">
              <VolumeX size={12} />
              <span>Quiet Mode (⌘U)</span>
            </span>
            <span className="text-white/30">·</span>
            <span className="text-[11px] text-white/70">1m adjacent hearing only</span>
          </>
        ) : inSpotlight ? (
          <>
            <span className="flex h-2 w-2 rounded-full bg-[#ffd24d] animate-ping" />
            <span className="font-bold text-[#ffd24d] flex items-center gap-1">
              <span>Town Hall Spotlight</span>
            </span>
            <span className="text-white/30">·</span>
            <span className="text-[11px] text-white/80">Broadcasting to entire office</span>
          </>
        ) : inPhoneBooth ? (
          <>
            <span className="flex h-2 w-2 rounded-full bg-[#c8f560] animate-pulse" />
            <span className="font-bold text-[#c8f560] flex items-center gap-1">
              <Lock size={12} />
              <span>Phone Booth</span>
            </span>
            <span className="text-white/30">·</span>
            <span className="font-semibold text-white/95">Acoustic Isolation</span>
            <span className="text-white/30">·</span>
            <span className="text-[11px] text-white/70">100% soundproof · 1-on-1 private calls</span>
          </>
        ) : isPrivateSpace ? (
          <>
            <span className="flex h-2 w-2 rounded-full bg-[#c8f560] animate-pulse" />
            <span className="font-bold text-[#c8f560] flex items-center gap-1">
              <Lock size={12} />
              <span>Private Space</span>
            </span>
            <span className="text-white/30">·</span>
            <span className="font-semibold text-white/95">{currentRoom?.name}</span>
            <span className="text-white/30">·</span>
            <span className="text-[11px] text-white/70">Audio is private to this room</span>
          </>
        ) : (
          <>
            <span className="flex h-2 w-2 rounded-full bg-emerald-400" />
            <span className="font-bold text-[#c8f560] flex items-center gap-1">
              <Globe size={12} />
              <span>{currentRoom ? currentRoom.name : "Open Floor"}</span>
            </span>
            <span className="text-white/30">·</span>
            <span className="text-[11px] text-white/70">Spatial audio zone · 3m range</span>
          </>
        )}

        {/* Quiet Mode Quick Toggle Button */}
        <button
          type="button"
          aria-pressed={isQuietMode}
          onClick={() => { toggleQuietMode(); playChime(); }}
          className={`ml-1.5 flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
            isQuietMode ? "bg-amber-400/20 text-amber-300 border border-amber-400/40" : "bg-white/10 text-white/70 hover:bg-white/20"
          }`}
          title="Toggle Quiet Mode (Cmd/Ctrl + U)"
        >
          {isQuietMode ? <VolumeX size={10} /> : <Radio size={10} />}
          <span>{isQuietMode ? "Quiet ON" : "Quiet"}</span>
        </button>
        {/* Sound FX Mute Toggle */}
        <button
          type="button"
          onClick={() => {
            const next = setSfxMuted(!sfxMuted);
            setSfxMutedState(next);
            if (!next) playSlideClick();
          }}
          className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
            sfxMuted ? "bg-red-500/20 text-red-200 border border-red-400/30" : "bg-white/10 text-white/70 hover:bg-white/20"
          }`}
          title={sfxMuted ? "Unmute sound effects" : "Mute sound effects"}
          aria-label={sfxMuted ? "Unmute sound effects" : "Mute sound effects"}
        >
          {sfxMuted ? <VolumeX size={10} /> : <Volume2 size={10} />}
          <span className="hidden sm:inline">{sfxMuted ? "SFX Off" : "SFX"}</span>
        </button>
        {/* Live Background Focus Sprint Indicator */}
        {(focusRunning || (focusSecondsLeft > 0 && focusSecondsLeft < focusDurationMinutes * 60)) && (
          <button
            type="button"
            onClick={() => {
              if (focusRunning) openPanel("focus");
              else startFocusTimer();
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              if (focusRunning) pauseFocusTimer();
              else startFocusTimer();
            }}
            className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold tabular-nums transition cursor-pointer ${
              focusRunning
                ? "bg-[#c8f560]/20 text-[#c8f560] border border-[#c8f560]/40"
                : "bg-white/10 text-white/80 hover:bg-white/20"
            }`}
            title={focusRunning ? "Focus timer running — click to open Focus panel" : "Focus timer paused — click to resume"}
          >
            <Clock size={10} />
            <span>
              {String(Math.floor(focusSecondsLeft / 60)).padStart(2, "0")}:
              {String(focusSecondsLeft % 60).padStart(2, "0")}
            </span>
          </button>
        )}
        </div>

        {screenShareError && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-red-400/30 bg-[#2d1616]/95 px-4 py-1.5 text-xs text-red-100 shadow-lg backdrop-blur-md">
            <span>{screenShareError}</span>
            <button
              type="button"
              onClick={() => setScreenShareError(null)}
              className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold hover:bg-white/20 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Gather.town Incoming Ring / Wave Notification Banner */}
        {incomingRings.length > 0 && (
          <div className="pointer-events-auto flex flex-col gap-2">
            {incomingRings.map((ring) => (
              <div
                key={ring.id}
                className="flex items-center gap-3 rounded-2xl border border-[#c8f560]/40 bg-[#121c17]/95 px-4 py-2.5 shadow-2xl backdrop-blur-md animate-in slide-in-from-top-3 text-white"
              >
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-[#c8f560] text-[#17211b] animate-bounce">
                  <Bell size={16} />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">
                    🔔 <span className="text-[#c8f560]">{ring.senderName}</span> rang your bell!
                  </p>
                  <p className="text-[10px] text-white/60">Wants to chat or connect</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playChime();
                    setClickTarget({ x: ring.senderPosition.x, z: ring.senderPosition.z });
                    dismissRing(ring.id);
                  }}
                  className="flex items-center gap-1 rounded-xl bg-[#c8f560] px-3 py-1 text-xs font-bold text-[#17211b] hover:bg-[#d8ff7a] transition cursor-pointer"
                >
                  <Navigation size={12} />
                  <span>Walk Over</span>
                </button>
                <button
                  type="button"
                  aria-label="Dismiss ring notification"
                  onClick={() => dismissRing(ring.id)}
                  className="rounded-lg p-1 text-white/50 hover:bg-white/10"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Following Target Floating Pill */}
        {followingPlayerId && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-white/20 bg-[#17211b]/95 px-3 py-1.5 text-xs text-white shadow-xl backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
            <span className="font-semibold text-white/90">Following Teammate</span>
            <button
              type="button"
              onClick={() => setFollowingPlayerId(null)}
              className="ml-2 rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/70 hover:bg-white/20"
            >
              Stop
            </button>
          </div>
        )}

        {/* 3. Boardroom Presenter Toolbar (Appears when in Executive Boardroom) */}
        {inBoardroom && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-white/20 bg-[#17211b]/95 p-2 shadow-2xl backdrop-blur-md text-white animate-in fade-in duration-200">
            <div className="flex items-center gap-2 px-3 border-r border-white/15">
              <span className="h-2 w-2 rounded-full bg-[#c8f560] animate-pulse" />
              <span className="text-xs font-bold text-[#c8f560]">Boardroom 85&quot; Display</span>
            </div>

            {isScreenSharing ? (
              <button
                type="button"
                onClick={stopScreenShare}
                className="flex items-center gap-1.5 rounded-xl bg-red-600/90 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-red-500 transition cursor-pointer"
              >
                <Square size={13} fill="currentColor" />
                <span>Stop Share ({presenterName || "Live"})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startScreenShare(displayName)}
                className="flex items-center gap-1.5 rounded-xl bg-[#c8f560] px-3 py-1.5 text-xs font-bold text-[#17211b] shadow-sm hover:bg-[#d8ff7a] transition cursor-pointer"
              >
                <MonitorPlay size={14} />
                <span>Share Screen to TV</span>
              </button>
            )}

            <div className="flex items-center gap-1 px-1">
              <button
                type="button"
                onClick={() => { prevBoardroomSlide(); playSlideClick(); }}
                className="rounded-lg p-1 hover:bg-white/10 text-white/80 cursor-pointer"
                title="Previous Slide"
                aria-label="Previous Slide"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="px-1 text-[11px] font-semibold text-white/70 select-none">
                Slide {boardroomSlide + 1} / 3
              </span>
              <button
                type="button"
                onClick={() => { nextBoardroomSlide(); playSlideClick(); }}
                className="rounded-lg p-1 hover:bg-white/10 text-white/80 cursor-pointer"
                title="Next Slide"
                aria-label="Next Slide"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowFullscreenTV(true)}
              className="rounded-lg p-1.5 hover:bg-white/10 text-white/80 cursor-pointer"
              title="Expand Presentation Fullscreen"
              aria-label="Expand Presentation Fullscreen"
            >
              <Maximize2 size={14} />
            </button>
          </div>
        )}
      </div>

      {/* 2. Gather.town Signature [X] Interaction Prompt */}
      {nearbyAction && (
        <div className="absolute bottom-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-black/10 bg-[#121c17]/95 px-4 py-2 text-white shadow-2xl backdrop-blur-md animate-in slide-in-from-bottom-2 duration-150">
          <kbd className="grid h-6 w-6 place-items-center rounded-lg bg-[#c8f560] text-xs font-black text-[#17211b] shadow-xs">
            X
          </kbd>
          <span className="text-xs font-medium text-white/90">
            Press <strong className="text-[#c8f560] font-bold">[X]</strong> or <strong className="text-white font-bold">[E]</strong> to {nearbyAction.label.toLowerCase()}
          </span>
          <button
            type="button"
            onClick={executeInteraction}
            className="ml-2 rounded-xl bg-white/10 px-3 py-1 text-xs font-bold text-[#c8f560] hover:bg-white/20 transition cursor-pointer"
          >
            Interact
          </button>
        </div>
      )}

      {/* Emote Radial Popup (Triggered by Z shortcut) */}
      {showEmoteWheel && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-40 mb-2 flex flex-col gap-1 rounded-2xl border border-black/10 bg-[#fffdf7] p-2 shadow-2xl backdrop-blur-md animate-in zoom-in-95 duration-150">
          <div className="px-2 py-1 text-[10px] font-bold text-[#68736b] uppercase tracking-wider text-center">
            Quick Reactions (Z)
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {emotes.map((item) => (
              <button
                type="button"
                key={item.emoji}
                onClick={() => handleEmoteClick(item.emoji)}
                className="flex flex-col items-center justify-center h-12 w-12 rounded-xl hover:bg-black/5 text-xl transition active:scale-90 cursor-pointer"
                title={item.label}
              >
                <span>{item.emoji}</span>
                <span className="text-[8px] font-semibold text-[#68736b]">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4. GitHub PR Review Modal */}
      {showPRModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPRModal(false);
          }}
        >
          <div className="w-full max-w-lg rounded-3xl border border-black/10 bg-[#fffdf7] p-6 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-black/10 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#17211b] text-[#c8f560]">
                  <GitPullRequest size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#17211b]">GitHub Pull Requests</h3>
                  <p className="text-xs text-[#68736b]">Active codebase changes for Startup OS</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close Pull Requests modal"
                onClick={() => setShowPRModal(false)}
                className="rounded-lg p-1.5 text-[#68736b] hover:bg-black/5 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {syncedGithubItems.length > 0 ? (
                syncedGithubItems.map((item) => {
                  const isMerged = item.isDone || mergedPRs.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between rounded-2xl border p-3.5 transition ${
                        isMerged ? "bg-emerald-50/60 border-emerald-200" : "bg-white border-black/10 hover:border-black/20"
                      }`}
                    >
                      <div className="min-w-0 flex-1 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-[#17211b]">#{item.code}</span>
                          <span className="truncate text-xs font-semibold text-[#17211b]">{item.title}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-[10px] text-[#68736b]">
                          <span>by {item.author}</span>
                          <span>·</span>
                          <code className="rounded bg-black/5 px-1 py-0.5">{item.branch}</code>
                          <span className="text-emerald-700 font-bold">Synced GitHub</span>
                        </div>
                      </div>

                      {isMerged ? (
                        <span className="flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-xs font-bold">
                          <Check size={12} /> Complete
                        </span>
                      ) : (
                        <button
                          onClick={() => handleMergePR(item.id, item.taskId)}
                          className="flex items-center gap-1.5 rounded-xl bg-[#17211b] text-[#c8f560] px-3 py-1.5 text-xs font-bold shadow-xs hover:bg-[#23583c] transition cursor-pointer"
                        >
                          <GitMerge size={13} />
                          <span>Mark Complete</span>
                        </button>
                      )}
                    </div>
                  );
                })
              ) : isDemoPreviewWorkspace ? (
                <>
                  <div className="rounded-xl bg-[#f7f5ee] px-3 py-1.5 text-[11px] font-medium text-[#68736b]">
                    Demo preview · Sync GitHub in Integrations on a cloud workspace to load live repository items.
                  </div>
                  {demoPreviewPRs.map((pr) => {
                    const isMerged = mergedPRs.includes(pr.id);
                    return (
                      <div
                        key={pr.id}
                        className={`flex items-center justify-between rounded-2xl border p-3.5 transition ${
                          isMerged ? "bg-emerald-50/60 border-emerald-200" : "bg-white border-black/10 hover:border-black/20"
                        }`}
                      >
                        <div className="min-w-0 flex-1 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[#17211b]">#{pr.code}</span>
                            <span className="truncate text-xs font-semibold text-[#17211b]">{pr.title}</span>
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[10px] text-[#68736b]">
                            <span>by {pr.author}</span>
                            <span>·</span>
                            <code className="rounded bg-black/5 px-1 py-0.5">{pr.branch}</code>
                            <span className="text-emerald-700 font-bold">{pr.additions}</span>
                            <span className="text-red-600 font-bold">{pr.deletions}</span>
                          </div>
                        </div>

                        {isMerged ? (
                          <span className="flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-xs font-bold">
                            <Check size={12} /> Merged
                          </span>
                        ) : (
                          <button
                            onClick={() => handleMergePR(pr.id)}
                            className="flex items-center gap-1.5 rounded-xl bg-[#17211b] text-[#c8f560] px-3 py-1.5 text-xs font-bold shadow-xs hover:bg-[#23583c] transition cursor-pointer"
                          >
                            <GitMerge size={13} />
                            <span>Merge PR</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </>
              ) : (
                <div className="rounded-2xl border border-black/10 bg-[#f7f5ee] p-5 text-center text-xs text-[#68736b]">
                  No synced GitHub issues or PRs yet. Connect GitHub in <strong>Integrations</strong> and run sync to review live engineering items here.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. Fullscreen Boardroom Display Mode */}
      {showFullscreenTV && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#0b1410] text-white p-6 backdrop-blur-md animate-in fade-in duration-200">
          <div className="flex items-center justify-between pb-4 border-b border-white/10">
            <div className="flex items-center gap-3">
              <span className="h-3 w-3 rounded-full bg-[#c8f560] animate-pulse" />
              <h2 className="text-lg font-bold">Executive Boardroom · 85&quot; Presentation Screen</h2>
            </div>
            <button
              onClick={() => setShowFullscreenTV(false)}
              className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
            >
              Close Fullscreen
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="w-full max-w-4xl aspect-video rounded-3xl bg-gradient-to-br from-[#132c22] to-[#0c1813] border border-white/20 p-8 shadow-2xl flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <span className="text-sm font-black tracking-widest text-[#c8f560] uppercase">
                  {boardroomSlide === 0 ? "🚀 LIVE SPRINT VELOCITY" : boardroomSlide === 1 ? "📡 SPATIAL OFFICE PRESENCE" : "📦 WORKSPACE DELIVERY SNAPSHOT"}
                </span>
                <span className="rounded bg-black/40 px-3 py-1 text-xs font-bold text-white/80">
                  Slide {boardroomSlide + 1} / 3
                </span>
              </div>
              <div className="my-auto py-8">
                <div className="text-5xl font-black text-white">
                  {boardroomSlide === 0
                    ? `${completionPct}% Complete`
                    : boardroomSlide === 1
                    ? `${remotePlayerCount + 1} Active Online`
                    : `${tasks.length - completedTaskCount} Open Tasks`}
                </div>
                <p className="mt-3 text-base text-white/75 font-medium">
                  {boardroomSlide === 0
                    ? `${completedTaskCount} of ${tasks.length} workspace tasks shipped · ${openHighPriorityCount} high-priority open`
                    : boardroomSlide === 1
                    ? `Transport: ${transportLabel} (${connectionState}) · Proximity WebRTC & Town Hall Spotlight ready`
                    : `${syncedGithubItems.length} synced GitHub items · Workspace channels and live whiteboard active`}
                </p>
              </div>
              <div className="flex items-center justify-between pt-4 border-t border-white/10 text-sm text-[#c8f560]">
                <button type="button" onClick={() => { prevBoardroomSlide(); playSlideClick(); }} className="hover:underline cursor-pointer">◀ Previous Slide</button>
                <button type="button" onClick={() => { nextBoardroomSlide(); playSlideClick(); }} className="hover:underline cursor-pointer">Next Slide ▶</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
