import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  user: null as { id: string } | null,
  membershipRole: null as string | null,
}));

vi.mock("@/lib/supabase/client", () => ({
  hasSupabaseConfig: true,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user } }),
    },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: table === "workspace_members" && state.membershipRole ? { role: state.membershipRole } : null,
              error: null,
            }),
          }),
        }),
      }),
    }),
  }),
}));

import { POST as livekitPost } from "@/app/api/livekit/token/route";
import { POST as assistantPost } from "@/app/api/ai/assistant/route";
import { useOfficeStore } from "@/features/virtual-office/store";

const WORKSPACE_UUID = "11111111-1111-4111-8111-111111111111";

describe("office security boundaries", () => {
  beforeEach(() => {
    state.user = null;
    state.membershipRole = null;
    useOfficeStore.getState().setCanEditLayout(true);
    useOfficeStore.getState().setIsMapmakerOpen(false);
    useOfficeStore.getState().clearRemotePlayers();
  });

  it("blocks AI assistant demo cookie bypass when Supabase auth is configured", async () => {
    const res = await assistantPost(
      new Request("http://localhost/api/ai/assistant", {
        method: "POST",
        headers: {
          cookie: "__demo_session=true",
        },
        body: JSON.stringify({
          mode: "chat",
          prompt: "Summarize launch status",
          workspaceName: "Northstar",
          tasks: [],
        }),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("enforces workspace membership, server-bound identity, and room scoping for LiveKit tokens", async () => {
    process.env.LIVEKIT_API_KEY = "test_key";
    process.env.LIVEKIT_API_SECRET = "test_secret_123456789012345678901234";
    process.env.NEXT_PUBLIC_LIVEKIT_URL = "wss://test.livekit.cloud";
    try {
      state.user = { id: "real-user-1" };

      const missingWorkspace = await livekitPost(
        new Request("http://localhost/api/livekit/token", {
          method: "POST",
          body: JSON.stringify({ roomName: "boardroom", identity: "spoofed-founder" }),
        }),
      );
      expect(missingWorkspace.status).toBe(400);

      state.membershipRole = null;
      const nonMember = await livekitPost(
        new Request("http://localhost/api/livekit/token", {
          method: "POST",
          body: JSON.stringify({
            workspaceId: WORKSPACE_UUID,
            roomName: "boardroom",
            identity: "spoofed-founder",
          }),
        }),
      );
      expect(nonMember.status).toBe(403);

      state.membershipRole = "member";
      const authorized = await livekitPost(
        new Request("http://localhost/api/livekit/token", {
          method: "POST",
          body: JSON.stringify({
            workspaceId: WORKSPACE_UUID,
            roomName: "boardroom",
            identity: "spoofed-founder",
            name: "Alice",
          }),
        }),
      );
      expect(authorized.status).toBe(200);
      const body = await authorized.json() as { identity: string; roomName: string; token: string };
      expect(body.identity).toBe("real-user-1");
      expect(body.roomName).toBe(`${WORKSPACE_UUID}:boardroom`);
      expect(authorized.headers.get("cache-control")).toContain("no-store");
    } finally {
      delete process.env.LIVEKIT_API_KEY;
      delete process.env.LIVEKIT_API_SECRET;
      delete process.env.NEXT_PUBLIC_LIVEKIT_URL;
    }
  });

  it("enforces Mapmaker layout RBAC, desk ownership, ring rate limiting, and remote player caps in office store", () => {
    const store = useOfficeStore.getState();

    // Non-admins cannot open Mapmaker
    store.setCanEditLayout(true);
    store.setIsMapmakerOpen(true);
    expect(useOfficeStore.getState().isMapmakerOpen).toBe(true);
    store.setCanEditLayout(false);
    expect(useOfficeStore.getState().isMapmakerOpen).toBe(false);
    store.toggleMapmaker();
    expect(useOfficeStore.getState().isMapmakerOpen).toBe(false);

    // Desk ownership prevents unauthorized remote unclaim or overwrite
    store.syncRemoteDeskClaim(2, { odId: "user-a", name: "Alice" }, "user-a");
    store.syncRemoteDeskClaim(2, { odId: "user-b", name: "Bob" }, "user-b");
    expect(useOfficeStore.getState().claimedDesks[2]?.odId).toBe("user-a");
    store.syncRemoteDeskClaim(2, null, "user-b");
    expect(useOfficeStore.getState().claimedDesks[2]?.odId).toBe("user-a");
    store.syncRemoteDeskClaim(2, null, "user-a");
    expect(useOfficeStore.getState().claimedDesks[2]).toBeUndefined();

    // Ring spam cooldown
    store.receiveIncomingRing("spammer-1", "Spam\u0007User");
    store.receiveIncomingRing("spammer-1", "Spam\u0007User");
    const rings = useOfficeStore.getState().incomingRings.filter((r) => r.senderId === "spammer-1");
    expect(rings).toHaveLength(1);
    expect(rings[0].senderName).toBe("SpamUser");

    // Remote players cap at 100
    for (let i = 0; i < 110; i++) {
      store.upsertRemotePlayer({
        id: `peer-${i}`,
        name: `Peer ${i}`,
        x: 0,
        z: 4,
        rotation: 0,
        updatedAt: Date.now(),
        color: "#58a77b",
      });
    }
    expect(Object.keys(useOfficeStore.getState().remotePlayers)).toHaveLength(100);
  });
});
