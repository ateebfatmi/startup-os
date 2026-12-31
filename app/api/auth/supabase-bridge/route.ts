import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasSupabaseConfig } from "@/lib/supabase/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  if (!hasSupabaseConfig || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.CLERK_SECRET_KEY) {
    return NextResponse.json(
      { error: "Auth bridge requires Clerk and Supabase service credentials." },
      { status: 503 },
    );
  }

  try {
    const { userId: clerkUserId } = await auth();
    if (!clerkUserId) {
      return NextResponse.json({ error: "Clerk authentication required." }, { status: 401 });
    }

    const clerkUser = await currentUser();
    const email =
      clerkUser?.emailAddresses.find((entry) => entry.id === clerkUser.primaryEmailAddressId)?.emailAddress ||
      clerkUser?.emailAddresses[0]?.emailAddress;

    if (!email) {
      return NextResponse.json({ error: "Clerk user has no email address." }, { status: 400 });
    }

    const displayName =
      clerkUser?.fullName?.trim() ||
      clerkUser?.firstName?.trim() ||
      email.split("@")[0] ||
      "Founder";

    const supabase = await createSupabaseServerClient();
    const {
      data: { user: currentSessionUser },
    } = await supabase.auth.getUser();

    if (currentSessionUser && currentSessionUser.email?.toLowerCase() === email.toLowerCase()) {
      return NextResponse.json({ bridged: true, userId: currentSessionUser.id });
    }

    const admin = createSupabaseAdminClient();
    const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
      options: {
        data: {
          display_name: displayName,
          clerk_user_id: clerkUserId,
        },
      },
    });

    const tokenHash = linkData?.properties?.hashed_token;
    if (linkError || !tokenHash) {
      return NextResponse.json(
        { error: linkError?.message || "Could not provision Supabase session." },
        { status: 500 },
      );
    }

    const { data: verified, error: verifyError } = await supabase.auth.verifyOtp({
      type: "magiclink",
      token_hash: tokenHash,
    });

    if (verifyError || !verified.user) {
      return NextResponse.json(
        { error: verifyError?.message || "Could not establish Supabase session." },
        { status: 500 },
      );
    }

    await admin
      .from("profiles")
      .upsert(
        {
          id: verified.user.id,
          display_name: displayName,
        },
        { onConflict: "id", ignoreDuplicates: true },
      );

    return NextResponse.json({ bridged: true, userId: verified.user.id });
  } catch (cause) {
    return NextResponse.json(
      { error: cause instanceof Error ? cause.message : "Auth bridge failed." },
      { status: 500 },
    );
  }
}
