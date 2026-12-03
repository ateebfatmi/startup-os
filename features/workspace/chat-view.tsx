"use client";

import { useEffect, useState } from "react";
import { Hash, Lock, Send, Smile, MessageSquare, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { ChatChannel, ChatMessage } from "./messaging-types";

const INITIAL_CHANNELS: ChatChannel[] = [
  { id: "c-general", workspaceId: "demo", name: "general", description: "Company-wide startup announcements and updates", isPrivate: false },
  { id: "c-engineering", workspaceId: "demo", name: "engineering", description: "Architecture, sprints, and code reviews", isPrivate: false },
  { id: "c-design", workspaceId: "demo", name: "design", description: "Design system, Figma explorations, and UI specs", isPrivate: false },
  { id: "c-founders", workspaceId: "demo", name: "founders", description: "Strategy, investor updates, and board meetings", isPrivate: true },
];

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: "m-1",
    workspaceId: "demo",
    channelId: "c-general",
    senderId: "dev-alex",
    senderName: "Alex Mercer",
    content: "Welcome to CrewVilla Virtual Office! 🚀 Check out the 3D office and grab a desk in engineering.",
    reactions: { "🚀": ["Maya Lin"], "👍": ["You"] },
    createdAt: Date.now() - 3600000,
  },
  {
    id: "m-2",
    workspaceId: "demo",
    channelId: "c-general",
    senderId: "design-maya",
    senderName: "Maya Lin",
    content: "Just updated the biophilic lounge styling in the Office Design studio. Let me know what you think!",
    createdAt: Date.now() - 1800000,
  },
];

const QUICK_REACTIONS = ["👍", "🚀", "❤️", "🔥"] as const;

export function ChatView({
  workspaceId,
  displayName,
}: {
  workspaceId: string;
  displayName: string;
}) {
  const channelsKey = `crewvilla-chat-channels:${workspaceId}`;
  const messagesKey = `crewvilla-chat-messages:${workspaceId}`;

  const [channels, setChannels] = useState<ChatChannel[]>(INITIAL_CHANNELS);
  const [activeChannelId, setActiveChannelId] = useState<string>("c-general");
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [inputContent, setInputContent] = useState("");
  const [channelQuery, setChannelQuery] = useState("");
  const [newChannelOpen, setNewChannelOpen] = useState(false);
  const [newChannelName, setNewChannelName] = useState("");
  const [newChannelDesc, setNewChannelDesc] = useState("");
  const [newChannelPrivate, setNewChannelPrivate] = useState(false);

  useEffect(() => {
    try {
      const savedChannels = window.localStorage.getItem(channelsKey);
      if (savedChannels) setChannels(JSON.parse(savedChannels) as ChatChannel[]);
      const savedMessages = window.localStorage.getItem(messagesKey);
      if (savedMessages) setMessages(JSON.parse(savedMessages) as ChatMessage[]);
    } catch {
      // Ignore storage read errors
    }
  }, [channelsKey, messagesKey]);

  const persistMessages = (next: ChatMessage[]) => {
    setMessages(next);
    try {
      window.localStorage.setItem(messagesKey, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  };

  const persistChannels = (next: ChatChannel[]) => {
    setChannels(next);
    try {
      window.localStorage.setItem(channelsKey, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  };

  const activeChannel = channels.find((c) => c.id === activeChannelId) || channels[0];
  const visibleChannels = channels.filter((c) =>
    !channelQuery.trim() || c.name.toLowerCase().includes(channelQuery.toLowerCase())
  );
  const channelMessages = messages.filter((m) => m.channelId === activeChannel.id);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputContent.trim()) return;

    const newMessage: ChatMessage = {
      id: `m-${Date.now()}`,
      workspaceId,
      channelId: activeChannel.id,
      senderId: "local-user",
      senderName: displayName || "You",
      content: inputContent.trim(),
      createdAt: Date.now(),
    };

    persistMessages([...messages, newMessage]);
    setInputContent("");
  };

  const toggleReaction = (messageId: string, emoji: string) => {
    const actor = displayName || "You";
    persistMessages(
      messages.map((msg) => {
        if (msg.id !== messageId) return msg;
        const current = msg.reactions || {};
        const users = current[emoji] || [];
        const exists = users.includes(actor);
        const nextUsers = exists ? users.filter((u) => u !== actor) : [...users, actor];
        const nextReactions = { ...current };
        if (nextUsers.length === 0) delete nextReactions[emoji];
        else nextReactions[emoji] = nextUsers;
        return { ...msg, reactions: nextReactions };
      })
    );
  };

  const handleCreateChannel = (e: React.FormEvent) => {
    e.preventDefault();
    const slug = newChannelName.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
    if (!slug) return;
    const channel: ChatChannel = {
      id: `c-${slug}-${Date.now().toString(36)}`,
      workspaceId,
      name: slug,
      description: newChannelDesc.trim() || "Team discussion channel",
      isPrivate: newChannelPrivate,
    };
    persistChannels([...channels, channel]);
    setActiveChannelId(channel.id);
    setNewChannelName("");
    setNewChannelDesc("");
    setNewChannelPrivate(false);
    setNewChannelOpen(false);
  };

  return (
    <div className="flex h-[calc(100vh-8.5rem)] rounded-3xl border border-black/10 bg-[#fffdf7] overflow-hidden shadow-sm m-4">
      {/* Channels Sidebar */}
      <div className="w-64 border-r border-black/10 bg-[#f7f5ee] flex flex-col">
        <div className="p-4 border-b border-black/10 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm text-[#17211b]">
            <MessageSquare size={16} className="text-[#173f2b]" />
            <span>Team Channels</span>
          </div>
          <button
            type="button"
            aria-label="New channel"
            onClick={() => setNewChannelOpen(true)}
            className="grid h-7 w-7 place-items-center rounded-lg bg-black/5 text-[#173f2b] hover:bg-black/10 transition cursor-pointer"
            title="Create channel"
          >
            <Plus size={14} />
          </button>
        </div>

        <div className="p-2 border-b border-black/[.06]">
          <div className="flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-2.5 py-1.5">
            <Search size={13} className="text-[#68736b]" />
            <input
              value={channelQuery}
              onChange={(e) => setChannelQuery(e.target.value)}
              placeholder="Find channel…"
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          <div className="px-3 py-1.5 text-[10px] font-bold text-[#68736b] uppercase tracking-wider">
            Channels ({visibleChannels.length})
          </div>
          {visibleChannels.map((channel) => {
            const isActive = channel.id === activeChannel.id;
            return (
              <button
                key={channel.id}
                onClick={() => setActiveChannelId(channel.id)}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer text-left ${
                  isActive
                    ? "bg-[#173f2b] text-[#c8f560]"
                    : "text-[#17211b] hover:bg-black/5"
                }`}
              >
                {channel.isPrivate ? <Lock size={14} /> : <Hash size={14} />}
                <span className="truncate">{channel.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 flex flex-col bg-white">
        {/* Header */}
        <div className="p-4 border-b border-black/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {activeChannel.isPrivate ? <Lock size={16} className="text-[#68736b]" /> : <Hash size={16} className="text-[#68736b]" />}
            <span className="font-bold text-sm text-[#17211b]">{activeChannel.name}</span>
            {activeChannel.description && (
              <span className="text-xs text-[#68736b] hidden sm:inline border-l border-black/10 pl-2 ml-1">
                {activeChannel.description}
              </span>
            )}
          </div>
          <span className="text-[11px] font-medium text-[#68736b]">{channelMessages.length} messages</span>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {channelMessages.length === 0 ? (
            <div className="grid h-full place-items-center text-center">
              <div className="max-w-xs space-y-2">
                <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-[#f7f5ee] text-[#173f2b]">
                  {activeChannel.isPrivate ? <Lock size={18} /> : <Hash size={18} />}
                </div>
                <p className="text-sm font-bold text-[#17211b]">Welcome to #{activeChannel.name}</p>
                <p className="text-xs text-[#68736b]">{activeChannel.description || "Send the first message to kick off the conversation."}</p>
              </div>
            </div>
          ) : (
            channelMessages.map((msg) => (
              <div key={msg.id} className="flex items-start gap-3 group rounded-2xl p-2 -mx-2 hover:bg-black/[.02] transition">
                <div className="h-9 w-9 shrink-0 rounded-xl bg-[#173f2b] text-[#c8f560] font-bold grid place-items-center text-xs">
                  {msg.senderName.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-[#17211b]">{msg.senderName}</span>
                      <span className="text-[10px] text-[#68736b]">
                        {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    <div className="hidden group-hover:flex items-center gap-1 rounded-lg border border-black/10 bg-white px-1.5 py-0.5 shadow-2xs">
                      {QUICK_REACTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => toggleReaction(msg.id, emoji)}
                          className="rounded px-1 text-xs hover:bg-black/5 cursor-pointer"
                          title={`React ${emoji}`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-[#2c3830] leading-relaxed break-words">{msg.content}</p>
                  {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {Object.entries(msg.reactions).map(([emoji, users]) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => toggleReaction(msg.id, emoji)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                            users.includes(displayName || "You")
                              ? "border-[#397455] bg-[#eef6e6] text-[#173f2b]"
                              : "border-black/10 bg-white text-[#526057] hover:bg-black/5"
                          }`}
                        >
                          <span>{emoji}</span>
                          <span>{users.length}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Composer */}
        <form onSubmit={handleSend} className="p-3 border-t border-black/10 flex items-center gap-2 bg-[#fffdf7]">
          <button
            type="button"
            onClick={() => setInputContent((v) => `${v}${v && !v.endsWith(" ") ? " " : ""}🚀 `)}
            aria-label="Insert rocket emoji"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-black/10 bg-white text-[#68736b] hover:text-[#173f2b] transition cursor-pointer"
            title="Quick emoji"
          >
            <Smile size={16} />
          </button>
          <input
            type="text"
            value={inputContent}
            onChange={(e) => setInputContent(e.target.value)}
            placeholder={`Message #${activeChannel.name}…`}
            className="flex-1 rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-xs text-[#17211b] focus:border-[#173f2b] focus:outline-none shadow-xs"
          />
          <Button
            type="submit"
            disabled={!inputContent.trim()}
            className="bg-[#173f2b] text-[#c8f560] hover:bg-[#102f21] px-4 py-2.5 rounded-xl cursor-pointer disabled:opacity-50"
          >
            <Send size={15} />
          </Button>
        </form>
      </div>

      <Dialog open={newChannelOpen} title="Create a team channel" onClose={() => setNewChannelOpen(false)}>
        <form onSubmit={handleCreateChannel} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">Channel name</label>
            <input
              required
              autoFocus
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              placeholder="e.g. launch-ops"
              className="input mt-1.5"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">Description</label>
            <input
              value={newChannelDesc}
              onChange={(e) => setNewChannelDesc(e.target.value)}
              placeholder="What is this channel for?"
              className="input mt-1.5"
            />
          </div>
          <label className="flex items-center gap-2.5 rounded-xl bg-black/[.03] p-3 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={newChannelPrivate}
              onChange={(e) => setNewChannelPrivate(e.target.checked)}
              className="h-4 w-4 accent-[#173f2b]"
            />
            <span>Make private to invited teammates</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setNewChannelOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={!newChannelName.trim()}>Create Channel</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
