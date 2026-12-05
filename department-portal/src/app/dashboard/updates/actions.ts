"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const idPattern = /^[0-9a-f-]{36}$/i;

export async function createAnnouncement(formData: FormData) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase.from("department_profiles")
    .select("role, account_status").eq("id", userId).maybeSingle();
  if (profile?.account_status !== "active" || !["admin", "owner", "faculty", "cr", "gr"].includes(profile.role)) {
    redirect("/dashboard/updates?error=role");
  }

  const offeringId = String(formData.get("course_offering_id") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  if (!idPattern.test(offeringId) || !title || title.length > 160 || !body || body.length > 4000) {
    redirect("/dashboard/updates?error=announcement");
  }

  const { error } = await supabase.from("department_announcements").insert({
    title,
    body,
    course_offering_id: offeringId,
    posted_by: userId,
  });
  if (error) redirect("/dashboard/updates?error=announcement");

  revalidatePath("/dashboard/updates");
  revalidatePath("/dashboard");
  redirect("/dashboard/updates?posted=announcement");
}
