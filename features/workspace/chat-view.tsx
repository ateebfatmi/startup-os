"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Hash, Lock, Send, Smile, MessageSquare, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { ChatChannel, ChatMessage } from "./messaging-types";
import {
  computeNextReactions,
  createDefaultChannels,
  createDefaultMessages,
  createWorkspaceChannel,
  getConversationMessages,
  loadDirectMessageContacts,
  loadWorkspaceMessaging,
  sendWorkspaceDirectMessage,
  sendWorkspaceMessage,
  subscribeToWorkspaceMessages,
  toggleWorkspaceReaction,
  type ConversationTarget,
  type DirectMessageContact,
} from "./messaging-service";

const QUICK_REACTIONS = ["👍", "🚀", "❤️", "🔥"] as const;

function renderFormattedMessage(content: string) {
  const parts = content.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={idx} className="rounded bg-black/[.06] px-1.5 py-0.5 font-mono text-[11px] text-[#173f2b]">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });
}

export function ChatView({
  workspaceId,
  displayName,
  initialDmPeer,
}: {
  workspaceId: string;
  displayName: string;
  initialDmPeer?: { id: string; name: string } | null;
}) {
  const [channels, setChannels] = useState<ChatChannel[]>(() => createDefaultChannels(workspaceId));
  const [contacts, setContacts] = useState<DirectMessageContact[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>("local-user");
  const [activeTarget, setActiveTarget] = useState<ConversationTarget>(
    initialDmPeer ? { kind: "dm", id: initialDmPeer.id } : { kind: "channel", id: "c-general" }
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() => createDefaultMessages(workspaceId));
  const [inputContent, setInputContent] = useState("");
  const [channelQuery, setChannelQuery] = useState("");
  const [messageQuery, setMessageQuery] = useState("");
  const [chatError, setChatError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [newChannelOpen, setNewChannelOpen] = useState(false);
  const [newChannelName, setNewChannelName] = useState("");
  const [newChannelDesc, setNewChannelDesc] = useState("");
  const [newChannelPrivate, setNewChannelPrivate] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [lastSeenAt, setLastSeenAt] = useState<Record<string, number>>(() => ({ "channel:c-general": Date.now() }));

  useEffect(() => {
    let active = true;
    setChatError(null);
    void loadWorkspaceMessaging(workspaceId).then((loaded) => {
      if (!active) return;
      setChannels(loaded.channels);
      setMessages(loaded.messages);
      setCurrentUserId(loaded.currentUserId);
      if (loaded.channels.length > 0) {
        setActiveTarget((current) =>
          current.kind === "dm" || loaded.channels.some((c) => c.id === current.id)
            ? current
            : { kind: "channel", id: loaded.channels[0].id }
        );
      }
      void loadDirectMessageContacts(workspaceId, loaded.currentUserId, displayName).then((peers) => {
        if (!active) return;
        if (initialDmPeer && !peers.some((p) => p.id === initialDmPeer.id)) {
          setContacts([{ id: initialDmPeer.id, name: initialDmPeer.name, role: "In office" }, ...peers]);
        } else {
          setContacts(peers);
        }
      }).catch(() => {});
    }).catch((err: unknown) => {
      if (active) setChatError(err instanceof Error ? err.message : "Could not load workspace messages");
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
  }, [displayName, initialDmPeer, workspaceId]);

  useEffect(() => {
    if (!initialDmPeer) return;
    setActiveTarget({ kind: "dm", id: initialDmPeer.id });
    setContacts((prev) =>
      prev.some((c) => c.id === initialDmPeer.id)
        ? prev
        : [{ id: initialDmPeer.id, name: initialDmPeer.name, role: "In office" }, ...prev]
    );
  }, [initialDmPeer]);

  const activeChannel =
    activeTarget.kind === "channel"
      ? channels.find((c) => c.id === activeTarget.id) || channels[0]
      : null;
  const activeContact =
    activeTarget.kind === "dm"
      ? contacts.find((c) => c.id === activeTarget.id) || null
      : null;

  const queryLower = channelQuery.trim().toLowerCase();
  const visibleChannels = channels.filter((c) => !queryLower || c.name.toLowerCase().includes(queryLower));
  const visibleContacts = contacts.filter((c) => !queryLower || c.name.toLowerCase().includes(queryLower));
  const activeMessages = getConversationMessages(messages, activeTarget, currentUserId);
  const filteredMessages = useMemo(() => {
    const q = messageQuery.trim().toLowerCase();
    return q
      ? activeMessages.filter((msg) => `${msg.senderName} ${msg.content}`.toLowerCase().includes(q))
      : activeMessages;
  }, [activeMessages, messageQuery]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    const key = `${activeTarget.kind}:${activeTarget.id}`;
    setLastSeenAt((prev) => ({ ...prev, [key]: Date.now() }));
  }, [activeTarget.id, activeTarget.kind, filteredMessages.length]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const content = inputContent.trim();
    if (!content) return;

    const optimisticId = `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimistic: ChatMessage = {
      id: optimisticId,
      workspaceId,
      channelId: activeChannel ? activeChannel.id : undefined,
      recipientId: activeContact ? activeContact.id : undefined,
      senderId: currentUserId,
      senderName: displayName || "You",
      content,
      reactions: {},
      createdAt: Date.now(),
    };
    setMessages((prev) => [...prev, optimistic]);
    setInputContent("");
    setChatError(null);

    const persistPromise = activeContact
      ? sendWorkspaceDirectMessage(workspaceId, {
          recipientId: activeContact.id,
          content,
          senderName: displayName || "You",
          currentUserId,
        })
      : sendWorkspaceMessage(workspaceId, {
          channelId: activeChannel!.id,
          content,
          senderName: displayName || "You",
        });

    void persistPromise
      .then((persisted) => {
        setMessages((prev) => prev.map((m) => (m.id === optimisticId ? persisted : m)));
      })
      .catch((error) => {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        setInputContent(content);
        setChatError(error instanceof Error ? error.message : "Failed to send message. Please retry.");
      });
  };

  const toggleReaction = (messageId: string, emoji: string) => {
    const actor = displayName || "You";
    setMessages((prev) => {
      const next = prev.map((msg) =>
        msg.id === messageId
          ? { ...msg, reactions: computeNextReactions(msg.reactions, emoji, actor) }
          : msg
      );
      void toggleWorkspaceReaction(workspaceId, next, messageId, emoji, actor).catch((error) => {
        setChatError(error instanceof Error ? error.message : "Failed to update reaction.");
      });
      return next;
    });
  };

  const handleCreateChannel = (e: React.FormEvent) => {
    e.preventDefault();
    const slug = newChannelName.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
    if (!slug) return;
    const description = newChannelDesc.trim() || "Team discussion channel";
    const isPrivate = newChannelPrivate;
    setNewChannelName("");
    setNewChannelDesc("");
    setNewChannelPrivate(false);
    setNewChannelOpen(false);
    setChatError(null);

    void createWorkspaceChannel(workspaceId, { name: slug, description, isPrivate })
      .then((channel) => {
        setChannels((prev) => (prev.some((c) => c.id === channel.id) ? prev : [...prev, channel]));
        setActiveTarget({ kind: "channel", id: channel.id });
      })
      .catch((error) => {
        setChatError(error instanceof Error ? error.message : "Failed to create channel.");
      });
  };

  return (
    <div className="flex h-[calc(100vh-8.5rem)] rounded-3xl border border-black/10 bg-[#fffdf7] overflow-hidden shadow-sm m-4 relative">
      {/* Channels Sidebar */}
      <div className={`${mobileSidebarOpen ? "flex absolute inset-y-0 left-0 z-20 shadow-2xl" : "hidden md:flex"} w-64 border-r border-black/10 bg-[#f7f5ee] flex-col`}>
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
              aria-label="Find channel or contact"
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
            const isActive = activeTarget.kind === "channel" && channel.id === activeChannel?.id;
            const seenAt = lastSeenAt[`channel:${channel.id}`] ?? 0;
            const unread = isActive
              ? 0
              : messages.filter((m) => m.channelId === channel.id && m.senderId !== currentUserId && m.createdAt > seenAt).length;
            return (
              <button
                type="button"
                key={channel.id}
                onClick={() => { setActiveTarget({ kind: "channel", id: channel.id }); setMobileSidebarOpen(false); }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer text-left ${
                  isActive
                    ? "bg-[#173f2b] text-[#c8f560]"
                    : "text-[#17211b] hover:bg-black/5"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {channel.isPrivate ? <Lock size={14} /> : <Hash size={14} />}
                  <span className="truncate">{channel.name}</span>
                </span>
                {unread > 0 && (
                  <span className="rounded-full bg-[#c8f560] px-1.5 py-0.5 text-[10px] font-bold text-[#173f2b]">
                    {unread}
                  </span>
                )}
              </button>
            );
          })}

          {visibleContacts.length > 0 && (
            <>
              <div className="px-3 pt-4 pb-1.5 text-[10px] font-bold text-[#68736b] uppercase tracking-wider">
                Direct Messages ({visibleContacts.length})
              </div>
              {visibleContacts.map((contact) => {
                const isActive = activeTarget.kind === "dm" && activeContact?.id === contact.id;
                return (
                  <button
                    type="button"
                    key={contact.id}
                    onClick={() => { setActiveTarget({ kind: "dm", id: contact.id }); setMobileSidebarOpen(false); }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer text-left ${
                      isActive
                        ? "bg-[#173f2b] text-[#c8f560]"
                        : "text-[#17211b] hover:bg-black/5"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md text-[10px] font-bold ${
                        isActive ? "bg-[#c8f560] text-[#173f2b]" : "bg-[#173f2b]/10 text-[#173f2b]"
                      }`}>
                        {contact.name.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="truncate">{contact.name}</span>
                    </span>
                    <span className={`text-[10px] capitalize ${isActive ? "text-[#c8f560]/75" : "text-[#68736b]"}`}>
                      {contact.role}
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 flex flex-col bg-white min-w-0">
        {/* Header */}
        <div className="p-4 border-b border-black/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              aria-label="Toggle channels list"
              className="md:hidden rounded-lg border border-black/10 px-2 py-1 text-xs font-semibold text-[#17211b] cursor-pointer"
            >
              Channels
            </button>
            {activeContact ? (
              <>
                <span className="grid h-6 w-6 place-items-center rounded-lg bg-[#173f2b] text-[10px] font-bold text-[#c8f560]">
                  {activeContact.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="font-bold text-sm text-[#17211b]">{activeContact.name}</span>
                <span className="text-xs text-[#68736b] hidden sm:inline border-l border-black/10 pl-2 ml-1 capitalize">
                  Direct Message · {activeContact.role}
                </span>
              </>
            ) : activeChannel ? (
              <>
                {activeChannel.isPrivate ? <Lock size={16} className="text-[#68736b]" /> : <Hash size={16} className="text-[#68736b]" />}
                <span className="font-bold text-sm text-[#17211b]">{activeChannel.name}</span>
                {activeChannel.description && (
                  <span className="text-xs text-[#68736b] hidden sm:inline border-l border-black/10 pl-2 ml-1">
                    {activeChannel.description}
                  </span>
                )}
              </>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-xl border border-black/10 bg-[#f7f5ee] px-2.5 py-1">
              <Search size={12} className="text-[#68736b]" />
              <input
                aria-label="Search messages"
                value={messageQuery}
                onChange={(e) => setMessageQuery(e.target.value)}
                placeholder="Search chat…"
                className="w-28 sm:w-36 bg-transparent text-xs outline-none"
              />
            </div>
            <span className="text-[11px] font-medium text-[#68736b]">{activeMessages.length} messages</span>
          </div>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {filteredMessages.length === 0 ? (
            <div className="grid h-full place-items-center text-center">
              <div className="max-w-xs space-y-2">
                <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-[#f7f5ee] text-[#173f2b]">
                  {messageQuery.trim() ? <Search size={18} /> : activeContact ? <MessageSquare size={18} /> : activeChannel?.isPrivate ? <Lock size={18} /> : <Hash size={18} />}
                </div>
                <p className="text-sm font-bold text-[#17211b]">
                  {messageQuery.trim()
                    ? "No matching messages"
                    : activeContact
                    ? `Direct message with ${activeContact.name}`
                    : `Welcome to #${activeChannel?.name}`}
                </p>
                <p className="text-xs text-[#68736b]">
                  {messageQuery.trim()
                    ? `Nothing matched "${messageQuery.trim()}" in this conversation.`
                    : activeContact
                    ? "Start a 1-on-1 conversation with your teammate."
                    : activeChannel?.description || "Send the first message to kick off the conversation."}
                </p>
                {messageQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => setMessageQuery("")}
                    className="rounded-lg border border-black/10 px-3 py-1 text-xs font-semibold text-[#173f2b] hover:bg-black/5 cursor-pointer"
                  >
                    Clear search
                  </button>
                )}
              </div>
            </div>
          ) : (
            filteredMessages.map((msg) => (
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
                      <button
                        type="button"
                        aria-label="Copy message"
                        title="Copy message"
                        onClick={() => {
                          void navigator.clipboard?.writeText(msg.content).then(() => {
                            setCopiedMsgId(msg.id);
                            window.setTimeout(() => setCopiedMsgId((cur) => (cur === msg.id ? null : cur)), 1500);
                          }).catch(() => {});
                        }}
                        className="rounded px-1 py-0.5 text-[#526057] hover:bg-black/5 cursor-pointer"
                      >
                        {copiedMsgId === msg.id ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-[#2c3830] leading-relaxed break-words">{renderFormattedMessage(msg.content)}</p>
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
          <div ref={messagesEndRef} />
        </div>

        {chatError && (
          <div className="flex items-center justify-between gap-2 border-t border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
            <span>{chatError}</span>
            <button
              type="button"
              onClick={() => setChatError(null)}
              className="font-semibold underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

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
            aria-label={activeContact ? `Message ${activeContact.name}` : `Message #${activeChannel?.name ?? "general"}`}
            value={inputContent}
            onChange={(e) => setInputContent(e.target.value)}
            placeholder={activeContact ? `Message @${activeContact.name}…` : `Message #${activeChannel?.name ?? "general"}…`}
            className="flex-1 rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-xs text-[#17211b] focus:border-[#173f2b] focus:outline-none shadow-xs"
          />
          <Button
            type="submit"
            aria-label="Send message"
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
            <label htmlFor="new-channel-name" className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">Channel name</label>
            <input
              id="new-channel-name"
              required
              autoFocus
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              placeholder="e.g. launch-ops"
              className="input mt-1.5"
            />
          </div>
          <div>
            <label htmlFor="new-channel-desc" className="block text-xs font-bold uppercase tracking-wider text-[#68736b]">Description</label>
            <input
              id="new-channel-desc"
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
