import { DEMO_WORKSPACE, fetchMyWorkspaces, isUuid } from "./workspace-service";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";
import {
  AcceptInvitationSchema,
  CreateInvitationSchema,
  computeInvitationStatus,
  generateRawToken,
  hashToken,
  RemoveMemberSchema,
  RevokeInvitationSchema,
  UpdateMemberRoleSchema,
  type InvitationStatus,
  type WorkspaceInvitation,
  type WorkspaceMember,
  type WorkspaceRole,
} from "./invitations";

export const INITIAL_DEMO_MEMBERS: WorkspaceMember[] = [
  {
    workspaceId: DEMO_WORKSPACE.id,
    userId: "demo-user-1",
    displayName: "Ateeb Fatmi",
    email: "ateeb@northstar.io",
    role: "owner",
    joinedAt: "2026-01-15T09:00:00.000Z",
  },
  {
    workspaceId: DEMO_WORKSPACE.id,
    userId: "demo-user-2",
    displayName: "Sarah Chen",
    email: "sarah@northstar.io",
    role: "admin",
    joinedAt: "2026-02-01T10:30:00.000Z",
  },
  {
    workspaceId: DEMO_WORKSPACE.id,
    userId: "demo-user-3",
    displayName: "Marcus Johnson",
    email: "marcus@northstar.io",
    role: "member",
    joinedAt: "2026-02-20T14:15:00.000Z",
  },
  {
    workspaceId: DEMO_WORKSPACE.id,
    userId: "demo-user-4",
    displayName: "Elena Rostova",
    email: "elena@contractor.com",
    role: "guest",
    joinedAt: "2026-03-05T16:00:00.000Z",
  },
];

export const INITIAL_DEMO_INVITATIONS: WorkspaceInvitation[] = [
  {
    id: "inv-demo-1",
    workspaceId: DEMO_WORKSPACE.id,
    email: "dev@crewvilla.workspace",
    role: "member",
    tokenHash: hashToken("demo-token-pending-1234567890"),
    invitedBy: "demo-user-1",
    invitedByName: "Ateeb Fatmi",
    expiresAt: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
    createdAt: new Date().toISOString(),
    status: "pending",
  },
  {
    id: "inv-demo-2",
    workspaceId: DEMO_WORKSPACE.id,
    email: "alex@northstar.io",
    role: "admin",
    tokenHash: hashToken("demo-token-accepted-1234567890"),
    invitedBy: "demo-user-1",
    invitedByName: "Ateeb Fatmi",
    expiresAt: new Date(Date.now() + 5 * 86400 * 1000).toISOString(),
    acceptedAt: new Date(Date.now() - 1 * 86400 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
    status: "accepted",
  },
  {
    id: "inv-demo-3",
    workspaceId: DEMO_WORKSPACE.id,
    email: "old-invite@partner.com",
    role: "guest",
    tokenHash: hashToken("demo-token-expired-1234567890"),
    invitedBy: "demo-user-2",
    invitedByName: "Sarah Chen",
    expiresAt: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 10 * 86400 * 1000).toISOString(),
    status: "expired",
  },
];

const LOCAL_MEMBERS_KEY = "crewvilla-demo-members";
const LOCAL_INVITES_KEY = "crewvilla-demo-invitations";

let memoryMembers: WorkspaceMember[] | null = null;
let memoryInvitations: WorkspaceInvitation[] | null = null;

export function getStoredLocalMembers(): WorkspaceMember[] {
  if (typeof window === "undefined") {
    if (!memoryMembers) memoryMembers = [...INITIAL_DEMO_MEMBERS];
    return memoryMembers;
  }
  const data = window.localStorage.getItem(LOCAL_MEMBERS_KEY);
  if (!data) return INITIAL_DEMO_MEMBERS;
  try {
    const parsed = JSON.parse(data) as unknown;
    return Array.isArray(parsed) ? (parsed as WorkspaceMember[]) : INITIAL_DEMO_MEMBERS;
  } catch {
    return INITIAL_DEMO_MEMBERS;
  }
}

export function saveStoredLocalMembers(members: WorkspaceMember[]) {
  memoryMembers = members;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCAL_MEMBERS_KEY, JSON.stringify(members));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function getStoredLocalInvitations(): WorkspaceInvitation[] {
  if (typeof window === "undefined") {
    if (!memoryInvitations) memoryInvitations = [...INITIAL_DEMO_INVITATIONS];
    return memoryInvitations;
  }
  const data = window.localStorage.getItem(LOCAL_INVITES_KEY);
  if (!data) return INITIAL_DEMO_INVITATIONS;
  try {
    const parsed = JSON.parse(data) as unknown;
    return Array.isArray(parsed) ? (parsed as WorkspaceInvitation[]) : INITIAL_DEMO_INVITATIONS;
  } catch {
    return INITIAL_DEMO_INVITATIONS;
  }
}

export function saveStoredLocalInvitations(invites: WorkspaceInvitation[]) {
  memoryInvitations = invites;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCAL_INVITES_KEY, JSON.stringify(invites));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export async function fetchWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  if (!hasSupabaseConfig || !isUuid(workspaceId)) {
    return getStoredLocalMembers().filter((member) => member.workspaceId === workspaceId);
  }

  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase
    .from("workspace_members")
    .select("workspace_id, user_id, role, joined_at, profiles(display_name, avatar_url)")
    .eq("workspace_id", workspaceId);

  if (error) {
    if (error.message.includes("invalid input syntax for type uuid")) {
      return getStoredLocalMembers().filter((member) => member.workspaceId === workspaceId);
    }
    throw new Error(error.message);
  }

  return (data || []).map((row) => {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      workspaceId: row.workspace_id,
      userId: row.user_id,
      role: row.role as WorkspaceRole,
      joinedAt: row.joined_at,
      displayName: profile?.display_name || "Workspace Teammate",
      avatarUrl: profile?.avatar_url || null,
    };
  });
}

export async function fetchWorkspaceInvitations(workspaceId: string): Promise<WorkspaceInvitation[]> {
  if (!hasSupabaseConfig || !isUuid(workspaceId)) {
    const invites = getStoredLocalInvitations();
    return invites.filter((inv) => inv.workspaceId === workspaceId).map((inv) => ({
      ...inv,
      status: computeInvitationStatus(inv.expiresAt, inv.acceptedAt),
    }));
  }

  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase
    .from("workspace_invitations")
    .select("id, workspace_id, email, role, token_hash, invited_by, expires_at, accepted_at, created_at, profiles:invited_by(display_name)")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false });

  if (error) {
    if (error.message.includes("invalid input syntax for type uuid")) {
      const invites = getStoredLocalInvitations();
      return invites.filter((inv) => inv.workspaceId === workspaceId).map((inv) => ({
        ...inv,
        status: computeInvitationStatus(inv.expiresAt, inv.acceptedAt),
      }));
    }
    throw new Error(error.message);
  }

  return (data || []).map((row) => {
    const inviter = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    const expiresAt = row.expires_at;
    const acceptedAt = row.accepted_at;
    return {
      id: row.id,
      workspaceId: row.workspace_id,
      email: row.email,
      role: row.role as WorkspaceRole,
      tokenHash: row.token_hash,
      invitedBy: row.invited_by,
      invitedByName: inviter?.display_name || "Teammate",
      expiresAt,
      acceptedAt,
      createdAt: row.created_at,
      status: computeInvitationStatus(expiresAt, acceptedAt),
    };
  });
}

export async function createWorkspaceInvitation(input: {
  workspaceId: string;
  email: string;
  role: WorkspaceRole;
}): Promise<{ invitation: WorkspaceInvitation; rawToken: string; inviteUrl: string }> {
  const validated = CreateInvitationSchema.parse(input);
  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString();

  if (!hasSupabaseConfig || !isUuid(validated.workspaceId)) {
    const localInvites = getStoredLocalInvitations();
    const newInvitation: WorkspaceInvitation = {
      id: `inv-local-${Date.now()}`,
      workspaceId: validated.workspaceId,
      email: validated.email,
      role: validated.role,
      tokenHash,
      invitedBy: "demo-user-1",
      invitedByName: "Ateeb Fatmi",
      expiresAt,
      createdAt: new Date().toISOString(),
      status: "pending",
    };
    saveStoredLocalInvitations([newInvitation, ...localInvites]);
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    return {
      invitation: newInvitation,
      rawToken,
      inviteUrl: `${origin}/invite/accept?token=${rawToken}`,
    };
  }

  const supabase = createSupabaseBrowserClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Authentication required");

  // Verify caller role in workspace
  const { data: membership } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", validated.workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership || !["owner", "admin"].includes(membership.role)) {
    throw new Error("Unauthorized: Only owners and admins can create workspace invitations");
  }

  const { data, error } = await supabase
    .from("workspace_invitations")
    .insert({
      workspace_id: validated.workspaceId,
      email: validated.email,
      role: validated.role,
      token_hash: tokenHash,
      invited_by: user.id,
      expires_at: expiresAt,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const created: WorkspaceInvitation = {
    id: data.id,
    workspaceId: data.workspace_id,
    email: data.email,
    role: data.role as WorkspaceRole,
    tokenHash: data.token_hash,
    invitedBy: data.invited_by,
    expiresAt: data.expires_at,
    createdAt: data.created_at,
    status: "pending",
  };

  return {
    invitation: created,
    rawToken,
    inviteUrl: `${origin}/invite/accept?token=${rawToken}`,
  };
}

export async function revokeWorkspaceInvitation(input: {
  workspaceId: string;
  invitationId: string;
}): Promise<void> {
  const validated = RevokeInvitationSchema.parse(input);

  if (!hasSupabaseConfig || !isUuid(validated.workspaceId)) {
    const localInvites = getStoredLocalInvitations().filter((inv) => inv.id !== validated.invitationId || inv.workspaceId !== validated.workspaceId);
    saveStoredLocalInvitations(localInvites);
    return;
  }

  const supabase = createSupabaseBrowserClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Authentication required");

  const { data: membership } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", validated.workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership || !["owner", "admin"].includes(membership.role)) {
    throw new Error("Unauthorized: Only owners and admins can revoke invitations");
  }

  const { error } = await supabase
    .from("workspace_invitations")
    .delete()
    .eq("id", validated.invitationId)
    .eq("workspace_id", validated.workspaceId);

  if (error) throw new Error(error.message);
}

export async function updateWorkspaceMemberRole(input: {
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
}): Promise<void> {
  const validated = UpdateMemberRoleSchema.parse(input);

  if (!hasSupabaseConfig || !isUuid(validated.workspaceId)) {
    const members = getStoredLocalMembers();
    const target = members.find((m) => m.userId === validated.userId && m.workspaceId === validated.workspaceId);
    if (!target) throw new Error("Member not found");

    if (target.role === "owner" && validated.role !== "owner") {
      const ownerCount = members.filter((m) => m.role === "owner" && m.workspaceId === validated.workspaceId).length;
      if (ownerCount <= 1) {
        throw new Error("Cannot demote the final owner of the workspace");
      }
    }

    const updated = members.map((m) => (m.userId === validated.userId && m.workspaceId === validated.workspaceId ? { ...m, role: validated.role } : m));
    saveStoredLocalMembers(updated);
    return;
  }

  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.rpc("update_workspace_member_role", {
    target_workspace: validated.workspaceId,
    target_user: validated.userId,
    new_role: validated.role,
  });

  if (error) throw new Error(error.message);
}

export async function removeWorkspaceMember(input: {
  workspaceId: string;
  userId: string;
}): Promise<void> {
  const validated = RemoveMemberSchema.parse(input);

  if (!hasSupabaseConfig || !isUuid(validated.workspaceId)) {
    const members = getStoredLocalMembers();
    const target = members.find((m) => m.userId === validated.userId && m.workspaceId === validated.workspaceId);
    if (!target) throw new Error("Member not found");

    if (target.role === "owner") {
      const ownerCount = members.filter((m) => m.role === "owner" && m.workspaceId === validated.workspaceId).length;
      if (ownerCount <= 1) {
        throw new Error("Cannot remove the final owner of the workspace");
      }
    }

    const updated = members.filter((m) => m.userId !== validated.userId || m.workspaceId !== validated.workspaceId);
    saveStoredLocalMembers(updated);
    return;
  }

  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.rpc("remove_workspace_member", {
    target_workspace: validated.workspaceId,
    target_user: validated.userId,
  });

  if (error) throw new Error(error.message);
}

export async function getInvitationPreview(rawToken: string): Promise<{
  id?: string;
  workspaceId: string;
  workspaceName: string;
  email: string;
  role: WorkspaceRole;
  expiresAt: string;
  acceptedAt?: string | null;
  inviterName: string;
  status: InvitationStatus;
}> {
  const validated = AcceptInvitationSchema.parse({ token: rawToken });
  const tokenHash = hashToken(validated.token);
  const localInvites = getStoredLocalInvitations();
  const matched = localInvites.find((inv) => inv.tokenHash === tokenHash);

  if (!hasSupabaseConfig || (matched && !isUuid(matched.workspaceId))) {
    if (!matched) {
      throw new Error("Invitation not found or invalid token");
    }
    return {
      id: matched.id,
      workspaceId: matched.workspaceId,
      workspaceName: (await fetchMyWorkspaces()).find((workspace) => workspace.id === matched.workspaceId)?.name ?? "Local workspace",
      email: matched.email,
      role: matched.role,
      expiresAt: matched.expiresAt,
      acceptedAt: matched.acceptedAt,
      inviterName: matched.invitedByName || "Ateeb Fatmi",
      status: computeInvitationStatus(matched.expiresAt, matched.acceptedAt),
    };
  }

  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.rpc("get_invitation_by_token", {
    token_text: validated.token,
  });

  if (error || !data || data.length === 0) {
    throw new Error("Invitation not found or invalid token");
  }

  const row = data[0];
  const expiresAt = row.expires_at;
  const acceptedAt = row.accepted_at;

  return {
    id: row.id,
    workspaceId: row.workspace_id,
    workspaceName: row.workspace_name,
    email: row.email,
    role: row.role as WorkspaceRole,
    expiresAt,
    acceptedAt,
    inviterName: row.inviter_name,
    status: computeInvitationStatus(expiresAt, acceptedAt),
  };
}

export async function acceptInvitationByToken(rawToken: string): Promise<{ workspaceId: string }> {
  const validated = AcceptInvitationSchema.parse({ token: rawToken });
  const localInvites = getStoredLocalInvitations();
  const tokenHash = hashToken(validated.token);
  const matched = localInvites.find((inv) => inv.tokenHash === tokenHash);

  if (!hasSupabaseConfig || (matched && !isUuid(matched.workspaceId))) {
    if (!matched) {
      throw new Error("Invitation not found or invalid token");
    }

    if (matched.acceptedAt) throw new Error("Invitation has already been accepted");
    if (new Date(matched.expiresAt).getTime() < Date.now()) throw new Error("Invitation has expired");

    matched.acceptedAt = new Date().toISOString();
    saveStoredLocalInvitations(localInvites);

    const localMembers = getStoredLocalMembers();
    if (!localMembers.some((m) => m.workspaceId === matched.workspaceId && m.email?.toLowerCase() === matched.email.toLowerCase())) {
      localMembers.push({
        workspaceId: matched.workspaceId,
        userId: `user-local-${Date.now()}`,
        displayName: matched.email.split("@")[0] || "New Teammate",
        email: matched.email,
        role: matched.role,
        joinedAt: new Date().toISOString(),
      });
      saveStoredLocalMembers(localMembers);
    }
    return { workspaceId: matched.workspaceId };
  }

  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.rpc("accept_workspace_invitation", {
    token_text: validated.token,
  });

  if (error) throw new Error(error.message);

  return { workspaceId: data as string };
}
