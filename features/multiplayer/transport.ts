import type { RealtimeChannel } from "@supabase/supabase-js";
import { io, Socket } from "socket.io-client";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";
import { isUuid } from "@/features/workspace/workspace-service";
import type { ConnectionState, PlayerSnapshot } from "@/features/virtual-office/types";
import { isPlayerSnapshot, normalizeSnapshot } from "./protocol";

export type OfficeBroadcastEvent =
  | { type: "emote"; senderId: string; senderName: string; emote: string; timestamp: number }
  | { type: "ring"; senderId: string; senderName: string; targetId: string; timestamp: number }
  | { type: "desk_claim"; deskId: string; occupantName: string | null; playerId: string };

function isOfficeBroadcastEvent(value: unknown): value is OfficeBroadcastEvent {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.type === "emote") {
    return (
      typeof candidate.senderId === "string" && candidate.senderId.length >= 1 && candidate.senderId.length <= 100 &&
      typeof candidate.senderName === "string" && candidate.senderName.length >= 1 && candidate.senderName.length <= 80 &&
      typeof candidate.emote === "string" && candidate.emote.length >= 1 && candidate.emote.length <= 16
    );
  }
  if (candidate.type === "ring") {
    return (
      typeof candidate.senderId === "string" && candidate.senderId.length >= 1 && candidate.senderId.length <= 100 &&
      typeof candidate.senderName === "string" && candidate.senderName.length >= 1 && candidate.senderName.length <= 80 &&
      typeof candidate.targetId === "string" && candidate.targetId.length >= 1 && candidate.targetId.length <= 100
    );
  }
  if (candidate.type === "desk_claim") {
    return (
      typeof candidate.deskId === "string" && /^\d{1,2}$/.test(candidate.deskId) &&
      Number(candidate.deskId) >= 0 && Number(candidate.deskId) <= 20 &&
      typeof candidate.playerId === "string" && candidate.playerId.length >= 1 && candidate.playerId.length <= 100 &&
      (candidate.occupantName === null || (typeof candidate.occupantName === "string" && candidate.occupantName.length >= 1 && candidate.occupantName.length <= 80))
    );
  }
  return false;
}

export type MultiplayerEvents = {
  onPlayer: (player: PlayerSnapshot) => void;
  onLeave: (playerId: string) => void;
  onState: (state: ConnectionState, label: string) => void;
  onOfficeEvent?: (event: OfficeBroadcastEvent) => void;
};

export interface MultiplayerTransport {
  connect(events: MultiplayerEvents): Promise<void>;
  publish(snapshot: PlayerSnapshot): Promise<void>;
  broadcastEvent?: (event: OfficeBroadcastEvent) => Promise<void>;
  disconnect(): Promise<void>;
}

type BrowserMessage =
  | { type: "join" | "snapshot" | "heartbeat"; player: PlayerSnapshot }
  | { type: "leave"; playerId: string }
  | { type: "office-event"; event: OfficeBroadcastEvent };

export class BrowserChannelTransport implements MultiplayerTransport {
  private channel: BroadcastChannel | null = null;
  private events: MultiplayerEvents | null = null;
  private latest: PlayerSnapshot | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private readonly handlePageHide = () => {
    if (this.latest) this.post({ type: "leave", playerId: this.latest.id });
  };
  private readonly handleStorage = (event: StorageEvent) => {
    if (event.key !== this.storageKey || !event.newValue || !this.events) return;
    try {
      const envelope = JSON.parse(event.newValue) as { message?: Partial<BrowserMessage> };
      if (envelope.message?.type === "leave" && typeof envelope.message.playerId === "string") {
        this.events.onLeave(envelope.message.playerId);
      }
    } catch {
      // Ignore malformed events from unrelated scripts on the same origin.
    }
  };

  constructor(private readonly workspaceId: string) {}

  private get storageKey() { return `crewvilla-presence-event:${this.workspaceId}`; }

  async connect(events: MultiplayerEvents) {
    this.events = events;
    events.onState("connecting", "Local network");
    if (typeof BroadcastChannel === "undefined") {
      events.onState("offline", "This browser does not support local presence");
      return;
    }
    this.channel = new BroadcastChannel(`crewvilla:${this.workspaceId}`);
    window.addEventListener("pagehide", this.handlePageHide);
    window.addEventListener("storage", this.handleStorage);
    this.channel.onmessage = (event: MessageEvent<unknown>) => {
      const message = event.data as Partial<BrowserMessage>;
      if ((message.type === "join" || message.type === "snapshot" || message.type === "heartbeat") && isPlayerSnapshot(message.player)) {
        events.onPlayer(normalizeSnapshot(message.player));
        if (message.type === "join" && this.latest) this.post({ type: "snapshot", player: this.latest });
      }
      if (message.type === "leave" && typeof message.playerId === "string") events.onLeave(message.playerId);
      if (message.type === "office-event" && isOfficeBroadcastEvent(message.event)) {
        events.onOfficeEvent?.(message.event);
      }
    };
    this.heartbeat = setInterval(() => { if (this.latest) this.post({ type: "heartbeat", player: { ...this.latest, updatedAt: Date.now() } }); }, 5_000);
    events.onState("connected", "Local network");
  }

  async publish(snapshot: PlayerSnapshot) {
    this.latest = normalizeSnapshot(snapshot);
    this.post({ type: "snapshot", player: this.latest });
  }

  async broadcastEvent(event: OfficeBroadcastEvent) {
    this.post({ type: "office-event", event });
  }

  async disconnect() {
    if (this.latest) this.post({ type: "leave", playerId: this.latest.id });
    window.removeEventListener("pagehide", this.handlePageHide);
    window.removeEventListener("storage", this.handleStorage);
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.channel?.close();
    this.channel = null;
    this.events?.onState("offline", "Local network");
  }

  private post(message: BrowserMessage) {
    this.channel?.postMessage(message);
    if (message.type === "leave") {
      try {
        window.localStorage.setItem(this.storageKey, JSON.stringify({ nonce: crypto.randomUUID(), message }));
      } catch {
        // Ignore storage errors in sandboxed/private contexts
      }
    }
  }
}

export class SupabaseRealtimeTransport implements MultiplayerTransport {
  private channel: RealtimeChannel | null = null;
  private fallback: BrowserChannelTransport | null = null;
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private events: MultiplayerEvents | null = null;
  private latest: PlayerSnapshot | null = null;
  private disconnected = false;
  private supabase = createSupabaseBrowserClient();

  constructor(private readonly workspaceId: string, private readonly playerId: string) {}

  private async teardownChannel() {
    if (this.fallbackTimer) {
      clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.channel) {
      try {
        await this.channel.untrack();
        await this.channel.unsubscribe();
        await this.supabase.removeChannel(this.channel);
      } catch {
        // Ignore teardown errors during reconnect/fallback transitions
      }
      this.channel = null;
    }
  }

  private async activateFallback(events: MultiplayerEvents) {
    if (this.fallback || this.disconnected) return;
    await this.teardownChannel();
    if (this.disconnected) return;
    this.fallback = new BrowserChannelTransport(this.workspaceId);
    await this.fallback.connect(events);
    if (this.latest && !this.disconnected) await this.fallback.publish(this.latest);
  }

  async connect(events: MultiplayerEvents) {
    this.disconnected = false;
    this.events = events;
    events.onState("connecting", "Supabase Realtime");

    const { data } = await this.supabase.auth.getSession();
    if (this.disconnected) return;
    if (!data.session) {
      await this.activateFallback(events);
      return;
    }

    // Clean up any existing channel with the same topic before subscribing
    const topic = `workspace:${this.workspaceId}`;
    await this.teardownChannel();
    if (this.disconnected) return;

    // Also remove any existing channel on the client with the same topic
    const existingChannels = this.supabase.getChannels();
    for (const c of existingChannels) {
      if (c.topic === topic || c.topic === `realtime:${topic}`) {
        await c.untrack();
        await c.unsubscribe();
        await this.supabase.removeChannel(c);
      }
    }
    if (this.disconnected) return;

    let hasConnectedOnce = false;
    this.fallbackTimer = setTimeout(() => {
      if (!hasConnectedOnce && !this.fallback && this.events) {
        void this.activateFallback(this.events);
      }
    }, 5_000);

    this.channel = this.supabase.channel(topic, {
      config: { private: true, presence: { key: this.playerId }, broadcast: { self: false, ack: false } },
    });

    this.channel
      .on("broadcast", { event: "player-transform" }, ({ payload }) => {
        if (isPlayerSnapshot(payload)) events.onPlayer(normalizeSnapshot(payload));
      })
      .on("broadcast", { event: "office-event" }, ({ payload }) => {
        if (isOfficeBroadcastEvent(payload)) events.onOfficeEvent?.(payload);
      })
      .on("presence", { event: "leave" }, ({ key }) => { if (key) events.onLeave(key); })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          hasConnectedOnce = true;
          if (this.fallbackTimer) {
            clearTimeout(this.fallbackTimer);
            this.fallbackTimer = null;
          }
          events.onState("connected", "Supabase Realtime");
          const currentChannel = this.channel;
          if (this.latest && currentChannel && !this.fallback) {
            await currentChannel.track(this.latest);
          }
        } else if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && !hasConnectedOnce) {
          await this.activateFallback(events);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          events.onState("reconnecting", "Supabase Realtime");
        } else if (status === "CLOSED") {
          if (!this.fallback) events.onState("offline", "Supabase Realtime");
        }
      });
  }

  async publish(snapshot: PlayerSnapshot) {
    this.latest = normalizeSnapshot(snapshot);
    if (this.fallback) {
      await this.fallback.publish(this.latest);
      return;
    }
    if (!this.channel) return;
    await Promise.all([
      this.channel.send({ type: "broadcast", event: "player-transform", payload: this.latest }),
      this.channel.track(this.latest),
    ]);
  }

  async broadcastEvent(event: OfficeBroadcastEvent) {
    if (this.fallback) {
      await this.fallback.broadcastEvent(event);
      return;
    }
    if (!this.channel) return;
    await this.channel.send({ type: "broadcast", event: "office-event", payload: event });
  }

  async disconnect() {
    this.disconnected = true;
    await this.teardownChannel();
    if (this.fallback) {
      await this.fallback.disconnect();
      this.fallback = null;
      return;
    }
    this.events?.onState("offline", "Supabase Realtime");
  }
}

export class SocketIOMultiplayerTransport implements MultiplayerTransport {
  private socket: Socket | null = null;
  private events: MultiplayerEvents | null = null;
  private latest: PlayerSnapshot | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly workspaceId: string,
    private readonly playerId: string,
    private readonly serverUrl: string = process.env.NEXT_PUBLIC_REALTIME_URL || "http://localhost:4001"
  ) {}

  async connect(events: MultiplayerEvents) {
    this.events = events;
    events.onState("connecting", "Socket.IO Multiplayer");

    let accessToken: string | undefined;
    if (hasSupabaseConfig) {
      try {
        const { data } = await createSupabaseBrowserClient().auth.getSession();
        accessToken = data.session?.access_token;
      } catch {
        // Proceed without token if session unavailable
      }
    }

    this.socket = io(this.serverUrl, {
      auth: accessToken ? { token: accessToken } : undefined,
      query: {
        workspaceId: this.workspaceId,
        userId: this.playerId,
      },
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      timeout: 5000,
    });

    this.socket.on("connect", () => {
      this.events?.onState("connected", "Socket.IO Multiplayer");
      if (this.latest) {
        this.socket?.emit("player:move", this.latest);
      }
      if (!this.heartbeat) {
        this.heartbeat = setInterval(() => {
          if (this.socket?.connected) this.socket.emit("player:heartbeat");
        }, 25_000);
      }
    });

    this.socket.on("room:players", (players: PlayerSnapshot[]) => {
      for (const p of players) {
        if (p.id !== this.playerId && isPlayerSnapshot(p)) {
          this.events?.onPlayer(normalizeSnapshot(p));
        }
      }
    });

    this.socket.on("player:joined", (player: PlayerSnapshot) => {
      if (player.id !== this.playerId && isPlayerSnapshot(player)) {
        this.events?.onPlayer(normalizeSnapshot(player));
      }
    });

    this.socket.on("player:moved", (player: PlayerSnapshot) => {
      if (player.id !== this.playerId && isPlayerSnapshot(player)) {
        this.events?.onPlayer(normalizeSnapshot(player));
      }
    });

    this.socket.on("player:left", (playerId: string) => {
      this.events?.onLeave(playerId);
    });

    this.socket.on("office:event", (event: unknown) => {
      if (isOfficeBroadcastEvent(event)) {
        this.events?.onOfficeEvent?.(event);
      }
    });

    this.socket.on("connect_error", () => {
      this.events?.onState("reconnecting", "Socket.IO Multiplayer");
    });

    this.socket.on("disconnect", () => {
      this.events?.onState("offline", "Socket.IO Multiplayer");
    });
  }

  async publish(snapshot: PlayerSnapshot) {
    this.latest = normalizeSnapshot(snapshot);
    if (!this.socket?.connected) return;
    this.socket.emit("player:move", this.latest);
  }

  async broadcastEvent(event: OfficeBroadcastEvent) {
    if (!this.socket?.connected) return;
    this.socket.emit("office:event", event);
  }

  async disconnect() {
    if (this.heartbeat) {
      clearInterval(this.heartbeat);
      this.heartbeat = null;
    }
    this.socket?.disconnect();
    this.socket = null;
    this.events?.onState("offline", "Socket.IO Multiplayer");
  }
}

export function createTransport(workspaceId: string, playerId: string): MultiplayerTransport {
  if (process.env.NEXT_PUBLIC_REALTIME_URL) {
    return new SocketIOMultiplayerTransport(workspaceId, playerId);
  }
  return hasSupabaseConfig && isUuid(workspaceId)
    ? new SupabaseRealtimeTransport(workspaceId, playerId)
    : new BrowserChannelTransport(workspaceId);
}

let activeTransport: MultiplayerTransport | null = null;

export function setActiveMultiplayerTransport(transport: MultiplayerTransport | null) {
  activeTransport = transport;
}

export function dispatchOfficeEvent(event: OfficeBroadcastEvent) {
  void activeTransport?.broadcastEvent?.(event);
}
