import type { RealtimeChannel } from "@supabase/supabase-js";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";
import { isUuid } from "@/features/workspace/workspace-service";
import type { SignalMessage } from "./types";

export interface SignalingTransport {
  connect(onMessage: (message: SignalMessage) => void): Promise<void>;
  send(message: SignalMessage): Promise<void>;
  disconnect(): Promise<void>;
}

export function isSignalMessage(value: unknown): value is SignalMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as Partial<SignalMessage>;
  return typeof message.roomId === "string" && typeof message.sourceId === "string" && typeof message.sourceName === "string" && ["join", "present", "offer", "answer", "ice", "media-state", "leave"].includes(message.type ?? "");
}

class BrowserSignalingTransport implements SignalingTransport {
  private channel: BroadcastChannel | null = null;
  constructor(private readonly workspaceId: string, private readonly roomId: string) {}
  async connect(onMessage: (message: SignalMessage) => void) {
    if (typeof BroadcastChannel === "undefined") throw new Error("This browser does not support local call signaling.");
    this.channel = new BroadcastChannel(`crewvilla-call:${this.workspaceId}:${this.roomId}`);
    this.channel.onmessage = (event: MessageEvent<unknown>) => { if (isSignalMessage(event.data)) onMessage(event.data); };
  }
  async send(message: SignalMessage) {
    try {
      this.channel?.postMessage(message);
    } catch {
      // Ignore postMessage errors if BroadcastChannel was already closed during disconnect
    }
  }
  async disconnect() { this.channel?.close(); this.channel = null; }
}

class SupabaseSignalingTransport implements SignalingTransport {
  private channel: RealtimeChannel | null = null;
  private fallback: BrowserSignalingTransport | null = null;
  private closed = false;
  constructor(private readonly workspaceId: string, private readonly roomId: string) {}
  async connect(onMessage: (message: SignalMessage) => void) {
    this.closed = false;
    const supabase = createSupabaseBrowserClient();
    const { data } = await supabase.auth.getSession();
    if (this.closed) return;
    if (!data.session) {
      this.fallback = new BrowserSignalingTransport(this.workspaceId, this.roomId);
      await this.fallback.connect(onMessage);
      return;
    }
    this.channel = supabase.channel(`call:${this.workspaceId}:${this.roomId}`, { config: { private: true, broadcast: { self: false, ack: false } } });
    this.channel.on("broadcast", { event: "signal" }, ({ payload }) => { if (isSignalMessage(payload)) onMessage(payload); });
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Signaling timed out")), 5000);
      this.channel?.subscribe((status) => {
        if (this.closed) {
          clearTimeout(timeout);
          resolve();
          return;
        }
        if (status === "SUBSCRIBED") {
          clearTimeout(timeout);
          resolve();
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          clearTimeout(timeout);
          reject(new Error("Could not connect to call signaling."));
        }
      });
    }).catch(async () => {
      await this.channel?.unsubscribe();
      this.channel = null;
      if (this.closed) return;
      this.fallback = new BrowserSignalingTransport(this.workspaceId, this.roomId);
      await this.fallback.connect(onMessage);
    });
  }
  async send(message: SignalMessage) {
    if (this.fallback) {
      await this.fallback.send(message);
      return;
    }
    await this.channel?.send({ type: "broadcast", event: "signal", payload: message });
  }
  async disconnect() {
    this.closed = true;
    if (this.fallback) {
      await this.fallback.disconnect();
      this.fallback = null;
    }
    await this.channel?.unsubscribe();
    this.channel = null;
  }
}

export function createSignalingTransport(workspaceId: string, roomId: string): SignalingTransport {
  return hasSupabaseConfig && isUuid(workspaceId) ? new SupabaseSignalingTransport(workspaceId, roomId) : new BrowserSignalingTransport(workspaceId, roomId);
}
