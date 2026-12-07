"use client";

import { useEffect, useRef, useState } from "react";
import { Hash, Maximize2, MessageSquare, Send, X } from "lucide-react";
import {
  createDefaultChannels,
  loadWorkspaceMessaging,
  sendWorkspaceMessage,
  subscribeToWorkspaceMessages,
} from "@/features/workspace/messaging-service";
import type { ChatChannel, ChatMessage } from "@/features/workspace/messaging-types";

export function SpatialChatDrawer({
  open,
  onClose,
  workspaceId,
  displayName,
  onOpenFullMessages,
}: {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  displayName: string;
  onOpenFullMessages: () => void;
}) {
  const [channels, setChannels] = useState<ChatChannel[]>(() => createDefaultChannels(workspaceId));
  const [activeChannelId, setActiveChannelId] = useState("c-general");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void loadWorkspaceMessaging(workspaceId).then((loaded) => {
      if (!active) return;
      setChannels(loaded.channels);
      setMessages(loaded.messages);
      if (loaded.channels.length > 0) {
        setActiveChannelId((current) =>
          loaded.channels.some((c) => c.id === current) ? current : loaded.channels[0].id
        );
      }
    });
    const unsubscribe = subscribeToWorkspaceMessages(workspaceId, {
      onChannelsUpdated: (nextChannels) => {
        if (active) setChannels(nextChannels);
      },
      onMessagesUpdated: (nextMessages) => {
        if (active) setMessages(nextMessages);
      },
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [open, workspaceId]);

  const activeChannel = channels.find((c) => c.id === activeChannelId) || channels[0];
  const visibleMessages = messages.filter((m) => m.channelId === activeChannel?.id).slice(-30);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, visibleMessages.length, activeChannelId]);

  if (!open) return null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || !activeChannel) return;

    const optimisticId = `quick-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimistic: ChatMessage = {
      id: optimisticId,
      workspaceId,
      channelId: activeChannel.id,
      senderId: "local-user",
      senderName: displayName || "You",
      content,
      reactions: {},
      createdAt: Date.now(),
    };
    setMessages((prev) => [...prev, optimistic]);
    setDraft("");

    void sendWorkspaceMessage(workspaceId, {
      channelId: activeChannel.id,
      content,
      senderName: displayName || "You",
    }).then((persisted) => {
      setMessages((prev) => prev.map((m) => (m.id === optimisticId ? persisted : m)));
    });
  };

  return (
    <section
      aria-label="Quick office chat"
      className="absolute bottom-20 left-4 z-30 flex h-80 w-80 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-white/50 bg-[#fffdf7]/[.96] shadow-2xl backdrop-blur-md animate-in slide-in-from-bottom-4 duration-150"
    >
      <div className="flex items-center justify-between border-b border-black/10 px-3 py-2.5 bg-[#173f2b] text-white">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare size={14} className="text-[#c8f560] shrink-0" />
          <select
            aria-label="Select office chat channel"
            value={activeChannel?.id || ""}
            onChange={(e) => setActiveChannelId(e.target.value)}
            className="bg-transparent text-xs font-bold text-white outline-none cursor-pointer truncate"
          >
            {channels.map((ch) => (
              <option key={ch.id} value={ch.id} className="text-[#17211b]">
                #{ch.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenFullMessages}
            className="rounded-lg p-1 text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
            title="Open full Messages view"
            aria-label="Expand full messages"
          >
            <Maximize2 size={13} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
            title="Close office chat"
            aria-label="Close office chat"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
        {visibleMessages.length === 0 ? (
          <div className="grid h-full place-items-center text-center text-[#68736b]">
            <div>
              <Hash size={18} className="mx-auto mb-1 text-[#173f2b]/40" />
              <p>No messages in #{activeChannel?.name}</p>
            </div>
          </div>
        ) : (
          visibleMessages.map((msg) => (
            <div key={msg.id} className="rounded-xl bg-black/[.035] px-2.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#17211b] truncate">{msg.senderName}</span>
                <span className="text-[10px] text-[#68736b] shrink-0">
                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
              <p className="mt-0.5 text-[#2c3830] leading-relaxed break-words">{msg.content}</p>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={handleSend} className="flex items-center gap-1.5 border-t border-black/10 p-2 bg-white">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Message #${activeChannel?.name || "general"}…`}
          className="min-w-0 flex-1 rounded-xl border border-black/10 bg-[#f7f5ee] px-3 py-1.5 text-xs text-[#17211b] outline-none focus:border-[#173f2b]"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Send quick message"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#173f2b] text-[#c8f560] hover:bg-[#102f21] disabled:opacity-40 cursor-pointer"
        >
          <Send size={13} />
        </button>
      </form>
    </section>
  );
}
