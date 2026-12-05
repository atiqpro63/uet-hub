import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const requestedNext = request.nextUrl.searchParams.get("next");
  const next = requestedNext?.startsWith("/") && !requestedNext.startsWith("//")
    ? requestedNext
    : "/dashboard";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const { data: auth } = await supabase.auth.getClaims();
      const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
      if (userId) {
        const { data: profile } = await supabase.from("department_profiles")
          .select("role, account_status").eq("id", userId).maybeSingle();
        const destination = profile?.account_status === "active" && ["student", "cr", "gr"].includes(profile.role) && next === "/dashboard"
          ? "/dashboard/enroll"
          : next;
        return NextResponse.redirect(new URL(destination, request.url));
      }
      return NextResponse.redirect(new URL(next, request.url));
    }
  }

  return NextResponse.redirect(new URL("/login?error=link", request.url));
}
