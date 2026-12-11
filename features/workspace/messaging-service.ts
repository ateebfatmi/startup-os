"use client";

import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";
import { isUuid } from "./workspace-service";
import { fetchWorkspaceMembers } from "./member-service";
import type { ChatChannel, ChatMessage } from "./messaging-types";

export interface DirectMessageContact {
  id: string;
  name: string;
  role: string;
}

export type ConversationTarget =
  | { kind: "channel"; id: string }
  | { kind: "dm"; id: string };

export const DEFAULT_CHANNEL_TEMPLATES: Array<Omit<ChatChannel, "workspaceId">> = [
  { id: "c-general", name: "general", description: "Company-wide startup announcements and updates", isPrivate: false },
  { id: "c-engineering", name: "engineering", description: "Architecture, sprints, and code reviews", isPrivate: false },
  { id: "c-design", name: "design", description: "Design system, Figma explorations, and UI specs", isPrivate: false },
  { id: "c-founders", name: "founders", description: "Strategy, investor updates, and board meetings", isPrivate: true },
];

export function createDefaultChannels(workspaceId: string): ChatChannel[] {
  return DEFAULT_CHANNEL_TEMPLATES.map((template) => ({ ...template, workspaceId }));
}

export function createDefaultMessages(workspaceId: string): ChatMessage[] {
  const now = Date.now();
  return [
    {
      id: "m-1",
      workspaceId,
      channelId: "c-general",
      senderId: "dev-alex",
      senderName: "Alex Mercer",
      content: "Welcome to CrewVilla Virtual Office! Check out the 3D office and grab a desk in engineering.",
      reactions: { "🚀": ["Maya Lin"], "👍": ["You"] },
      createdAt: now - 3600000,
    },
    {
      id: "m-2",
      workspaceId,
      channelId: "c-general",
      senderId: "design-maya",
      senderName: "Maya Lin",
      content: "Just updated the biophilic lounge styling in the Office Design studio. Let me know what you think!",
      createdAt: now - 1800000,
    },
  ];
}

const channelsStorageKey = (workspaceId: string) => `crewvilla-chat-channels:${workspaceId}`;
const messagesStorageKey = (workspaceId: string) => `crewvilla-chat-messages:${workspaceId}`;

function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    return parsed as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage write errors
  }
}

async function getAuthenticatedSupabase(workspaceId: string) {
  if (!hasSupabaseConfig || !isUuid(workspaceId)) return null;
  try {
    const supabase = createSupabaseBrowserClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return null;
    return { supabase, user: data.user };
  } catch {
    return null;
  }
}

export function computeNextReactions(
  reactions: Record<string, string[]> | undefined,
  emoji: string,
  actorName: string
): Record<string, string[]> {
  const current = reactions || {};
  const users = current[emoji] || [];
  const exists = users.includes(actorName);
  const nextUsers = exists ? users.filter((u) => u !== actorName) : [...users, actorName];
  const nextReactions = { ...current };
  if (nextUsers.length === 0) delete nextReactions[emoji];
  else nextReactions[emoji] = nextUsers;
  return nextReactions;
}

export function getConversationMessages(
  messages: ChatMessage[],
  target: ConversationTarget,
  currentUserId: string
): ChatMessage[] {
  if (target.kind === "channel") {
    return messages.filter((m) => m.channelId === target.id);
  }
  return messages.filter(
    (m) =>
      !m.channelId &&
      ((m.senderId === currentUserId && m.recipientId === target.id) ||
        (m.senderId === target.id && m.recipientId === currentUserId))
  );
}

export async function loadDirectMessageContacts(
  workspaceId: string,
  currentUserId: string,
  currentDisplayName: string
): Promise<DirectMessageContact[]> {
  try {
    const members = await fetchWorkspaceMembers(workspaceId);
    const peers = members
      .filter((m) =>
        hasSupabaseConfig && isUuid(workspaceId)
          ? m.userId !== currentUserId
          : m.userId !== currentUserId && m.displayName !== currentDisplayName
      )
      .map((m) => ({ id: m.userId, name: m.displayName, role: m.role }));
    if (peers.length > 0 || (hasSupabaseConfig && isUuid(workspaceId))) {
      return peers;
    }
  } catch {
    if (hasSupabaseConfig && isUuid(workspaceId)) return [];
  }
  return [
    { id: "dev-alex", name: "Alex Mercer", role: "Engineering" },
    { id: "design-maya", name: "Maya Lin", role: "Design" },
  ];
}

export async function loadWorkspaceMessaging(workspaceId: string): Promise<{
  channels: ChatChannel[];
  messages: ChatMessage[];
  currentUserId: string;
  persistentBackend: "supabase" | "local";
}> {
  const authCtx = await getAuthenticatedSupabase(workspaceId);
  if (!authCtx) {
    return {
      channels: readLocalJson(channelsStorageKey(workspaceId), createDefaultChannels(workspaceId)),
      messages: readLocalJson(messagesStorageKey(workspaceId), createDefaultMessages(workspaceId)),
      currentUserId: "local-user",
      persistentBackend: "local",
    };
  }

  const { supabase, user } = authCtx;
  let { data: channelRows, error: channelError } = await supabase
    .from("channels")
    .select("id, workspace_id, name, description, is_private, created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });

  if (channelError) {
    return {
      channels: readLocalJson(channelsStorageKey(workspaceId), createDefaultChannels(workspaceId)),
      messages: readLocalJson(messagesStorageKey(workspaceId), createDefaultMessages(workspaceId)),
      currentUserId: "local-user",
      persistentBackend: "local",
    };
  }

  if (!channelRows || channelRows.length === 0) {
    const { data: seeded } = await supabase
      .from("channels")
      .insert(
        DEFAULT_CHANNEL_TEMPLATES.map((t) => ({
          workspace_id: workspaceId,
          name: t.name,
          description: t.description ?? "",
          is_private: t.isPrivate,
          created_by: user.id,
        }))
      )
      .select("id, workspace_id, name, description, is_private, created_at");
    channelRows = seeded ?? [];
  }

  const dedupedChannelsMap = new Map<string, ChatChannel>();
  for (const row of channelRows || []) {
    if (!dedupedChannelsMap.has(row.name)) {
      dedupedChannelsMap.set(row.name, {
        id: row.id,
        workspaceId: row.workspace_id,
        name: row.name,
        description: row.description ?? undefined,
        isPrivate: Boolean(row.is_private),
      });
    }
  }
  const channels = Array.from(dedupedChannelsMap.values());

  const { data: messageRows } = await supabase
    .from("messages")
    .select("id, workspace_id, channel_id, sender_id, recipient_id, content, reactions, created_at, profiles(display_name)")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true })
    .limit(250);

  const messages: ChatMessage[] = (messageRows || []).map((row) => {
    const profileRaw = (row as { profiles?: { display_name?: string } | Array<{ display_name?: string }> }).profiles;
    const profile = Array.isArray(profileRaw) ? profileRaw[0] : profileRaw;
    return {
      id: row.id,
      workspaceId: row.workspace_id,
      channelId: row.channel_id ?? undefined,
      senderId: row.sender_id,
      senderName: profile?.display_name || "Teammate",
      recipientId: row.recipient_id ?? undefined,
      content: row.content,
      reactions: (row.reactions as Record<string, string[]>) || {},
      createdAt: new Date(row.created_at).getTime(),
    };
  });

  return {
    channels: channels.length > 0 ? channels : createDefaultChannels(workspaceId),
    messages,
    currentUserId: user.id,
    persistentBackend: "supabase",
  };
}

export async function createWorkspaceChannel(
  workspaceId: string,
  input: { name: string; description?: string; isPrivate: boolean }
): Promise<ChatChannel> {
  const slug = input.name.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) throw new Error("Channel name must contain letters or numbers.");
  const authCtx = await getAuthenticatedSupabase(workspaceId);
  if (authCtx) {
    const { supabase, user } = authCtx;
    const { data, error } = await supabase
      .from("channels")
      .insert({
        workspace_id: workspaceId,
        name: slug,
        description: input.description?.trim() || "Team discussion channel",
        is_private: input.isPrivate,
        created_by: user.id,
      })
      .select("id, workspace_id, name, description, is_private")
      .single();
    if (error) throw new Error(error.message);
    if (data) {
      return {
        id: data.id,
        workspaceId: data.workspace_id,
        name: data.name,
        description: data.description ?? undefined,
        isPrivate: Boolean(data.is_private),
      };
    }
  }

  const current = readLocalJson(channelsStorageKey(workspaceId), createDefaultChannels(workspaceId));
  const existing = current.find((c) => c.name === slug);
  if (existing) return existing;
  const channel: ChatChannel = {
    id: `c-${slug}-${Date.now().toString(36)}`,
    workspaceId,
    name: slug,
    description: input.description?.trim() || "Team discussion channel",
    isPrivate: input.isPrivate,
  };
  writeLocalJson(channelsStorageKey(workspaceId), [...current, channel]);
  return channel;
}

export async function sendWorkspaceMessage(
  workspaceId: string,
  input: { channelId: string; content: string; senderName: string }
): Promise<ChatMessage> {
  const content = input.content.trim();
  if (!content) throw new Error("Message cannot be empty.");
  const authCtx = await getAuthenticatedSupabase(workspaceId);
  if (authCtx && isUuid(input.channelId)) {
    const { supabase, user } = authCtx;
    const { data, error } = await supabase
      .from("messages")
      .insert({
        workspace_id: workspaceId,
        channel_id: input.channelId,
        sender_id: user.id,
        content,
        reactions: {},
      })
      .select("id, workspace_id, channel_id, sender_id, content, reactions, created_at")
      .single();
    if (error) throw new Error(error.message);
    if (data) {
      return {
        id: data.id,
        workspaceId: data.workspace_id,
        channelId: data.channel_id ?? undefined,
        senderId: data.sender_id,
        senderName: input.senderName || "You",
        content: data.content,
        reactions: (data.reactions as Record<string, string[]>) || {},
        createdAt: new Date(data.created_at).getTime(),
      };
    }
  }

  const newMessage: ChatMessage = {
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    workspaceId,
    channelId: input.channelId,
    senderId: "local-user",
    senderName: input.senderName || "You",
    content: input.content.trim(),
    reactions: {},
    createdAt: Date.now(),
  };
  const current = readLocalJson(messagesStorageKey(workspaceId), createDefaultMessages(workspaceId));
  writeLocalJson(messagesStorageKey(workspaceId), [...current, newMessage]);
  return newMessage;
}

export async function sendWorkspaceDirectMessage(
  workspaceId: string,
  input: { recipientId: string; content: string; senderName: string; currentUserId?: string }
): Promise<ChatMessage> {
  const content = input.content.trim();
  if (!content) throw new Error("Message cannot be empty.");
  const authCtx = await getAuthenticatedSupabase(workspaceId);
  if (authCtx && isUuid(input.recipientId)) {
    const { supabase, user } = authCtx;
    const { data, error } = await supabase
      .from("messages")
      .insert({
        workspace_id: workspaceId,
        channel_id: null,
        recipient_id: input.recipientId,
        sender_id: user.id,
        content,
        reactions: {},
      })
      .select("id, workspace_id, channel_id, recipient_id, sender_id, content, reactions, created_at")
      .single();
    if (error) throw new Error(error.message);
    if (data) {
      return {
        id: data.id,
        workspaceId: data.workspace_id,
        channelId: undefined,
        recipientId: data.recipient_id ?? undefined,
        senderId: data.sender_id,
        senderName: input.senderName || "You",
        content: data.content,
        reactions: (data.reactions as Record<string, string[]>) || {},
        createdAt: new Date(data.created_at).getTime(),
      };
    }
  }

  const newMessage: ChatMessage = {
    id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    workspaceId,
    recipientId: input.recipientId,
    senderId: input.currentUserId || "local-user",
    senderName: input.senderName || "You",
    content: input.content.trim(),
    reactions: {},
    createdAt: Date.now(),
  };
  const current = readLocalJson(messagesStorageKey(workspaceId), createDefaultMessages(workspaceId));
  writeLocalJson(messagesStorageKey(workspaceId), [...current, newMessage]);
  return newMessage;
}

export async function toggleWorkspaceReaction(
  workspaceId: string,
  messages: ChatMessage[],
  messageId: string,
  emoji: string,
  actorName: string
): Promise<ChatMessage[]> {
  let updatedReactions: Record<string, string[]> | null = null;
  const next = messages.map((msg) => {
    if (msg.id !== messageId) return msg;
    updatedReactions = computeNextReactions(msg.reactions, emoji, actorName);
    return { ...msg, reactions: updatedReactions };
  });

  if (updatedReactions) {
    const authCtx = await getAuthenticatedSupabase(workspaceId);
    if (authCtx && isUuid(messageId)) {
      await authCtx.supabase
        .from("messages")
        .update({ reactions: updatedReactions, updated_at: new Date().toISOString() })
        .eq("id", messageId)
        .eq("workspace_id", workspaceId);
      return next;
    }
  }

  writeLocalJson(messagesStorageKey(workspaceId), next);
  return next;
}

export function subscribeToWorkspaceMessages(
  workspaceId: string,
  callbacks: {
    onChannelsUpdated: (channels: ChatChannel[]) => void;
    onMessagesUpdated: (messages: ChatMessage[]) => void;
  }
): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (event.key === channelsStorageKey(workspaceId) && event.newValue) {
      try {
        const parsed = JSON.parse(event.newValue) as unknown;
        if (Array.isArray(parsed)) callbacks.onChannelsUpdated(parsed as ChatChannel[]);
      } catch {
        // Ignore storage parse error
      }
    }
    if (event.key === messagesStorageKey(workspaceId) && event.newValue) {
      try {
        const parsed = JSON.parse(event.newValue) as unknown;
        if (Array.isArray(parsed)) callbacks.onMessagesUpdated(parsed as ChatMessage[]);
      } catch {
        // Ignore storage parse error
      }
    }
  };
  window.addEventListener("storage", handleStorage);

  if (!hasSupabaseConfig || !isUuid(workspaceId)) {
    return () => window.removeEventListener("storage", handleStorage);
  }

  const supabase = createSupabaseBrowserClient();
  const channel = supabase
    .channel(`chat:${workspaceId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "messages", filter: `workspace_id=eq.${workspaceId}` },
      () => {
        void loadWorkspaceMessaging(workspaceId).then((res) => {
          callbacks.onMessagesUpdated(res.messages);
        });
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "channels", filter: `workspace_id=eq.${workspaceId}` },
      () => {
        void loadWorkspaceMessaging(workspaceId).then((res) => {
          callbacks.onChannelsUpdated(res.channels);
        });
      }
    )
    .subscribe();

  return () => {
    window.removeEventListener("storage", handleStorage);
    void supabase.removeChannel(channel);
  };
}
