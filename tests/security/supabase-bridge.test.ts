import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  getUser: vi.fn(),
  verifyOtp: vi.fn(),
  generateLink: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mocks.auth,
  currentUser: mocks.currentUser,
}));

vi.mock("@/lib/supabase/client", () => ({
  hasSupabaseConfig: true,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: mocks.getUser,
      verifyOtp: mocks.verifyOtp,
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    auth: {
      admin: {
        generateLink: mocks.generateLink,
      },
    },
    from: () => ({
      upsert: mocks.upsert,
    }),
  }),
}));

import { POST } from "@/app/api/auth/supabase-bridge/route";

describe("POST /api/auth/supabase-bridge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-test-key";
    process.env.CLERK_SECRET_KEY = "clerk-secret-test-key";
  });

  it("rejects unauthenticated callers with 401", async () => {
    mocks.auth.mockResolvedValueOnce({ userId: null });
    const response = await POST();
    expect(response.status).toBe(401);
  });

  it("bridges a Clerk-authenticated founder into a Supabase Auth session", async () => {
    mocks.auth.mockResolvedValueOnce({ userId: "user_clerk_123" });
    mocks.currentUser.mockResolvedValueOnce({
      primaryEmailAddressId: "email_1",
      emailAddresses: [{ id: "email_1", emailAddress: "founder@acme.dev" }],
      fullName: "Ada Lovelace",
    });
    mocks.getUser.mockResolvedValueOnce({ data: { user: null } });
    mocks.generateLink.mockResolvedValueOnce({
      data: { properties: { hashed_token: "hashed-otp-token" } },
      error: null,
    });
    mocks.verifyOtp.mockResolvedValueOnce({
      data: { user: { id: "11111111-1111-4111-8111-111111111111", email: "founder@acme.dev" } },
      error: null,
    });
    mocks.upsert.mockResolvedValueOnce({ error: null });

    const response = await POST();
    const body = (await response.json()) as { bridged: boolean; userId: string };
    expect(response.status).toBe(200);
    expect(body).toEqual({ bridged: true, userId: "11111111-1111-4111-8111-111111111111" });
    expect(mocks.verifyOtp).toHaveBeenCalledWith({
      type: "magiclink",
      token_hash: "hashed-otp-token",
    });
  });
});
