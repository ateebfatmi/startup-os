import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
const hasSupabaseConfig = Boolean(supabaseUrl && supabaseAnonKey);
const allowLocalDemo = !hasSupabaseConfig || process.env.CREWVILLA_E2E_DEMO === "1";

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isProtected =
    pathname.startsWith("/office") ||
    pathname.startsWith("/onboarding") ||
    pathname.startsWith("/reset-password");

  if (isProtected) {
    if (allowLocalDemo) {
      if (request.nextUrl.searchParams.get("demo") === "true") {
        const response = NextResponse.next();
        response.cookies.set("__demo_session", "true", {
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
        });
        return response;
      }

      if (request.cookies.get("__demo_session")) {
        return NextResponse.next();
      }

      if (process.env.CREWVILLA_E2E_DEMO === "1" && !hasSupabaseConfig && !process.env.VERCEL) {
        return NextResponse.next();
      }
    }

    if (hasSupabaseConfig && supabaseUrl && supabaseAnonKey) {
      let response = NextResponse.next({ request });
      const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (cookiesToSet: Parameters<SetAllCookies>[0]) => {
            cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
            response = NextResponse.next({ request });
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options),
            );
          },
        },
      });
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        return response;
      }
    }

    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    const redirect = NextResponse.redirect(login);
    if (request.cookies.get("__demo_session")) {
      redirect.cookies.delete("__demo_session");
    }
    return redirect;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
