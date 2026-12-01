"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const idPattern = /^[0-9a-f-]{36}$/i;
const staffRoles = ["faculty", "cr", "gr", "admin"];

async function activeAccount() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) redirect("/login");
  const { data: profile } = await supabase.from("department_profiles")
    .select("role, account_status").eq("id", userId).maybeSingle();
  if (profile?.account_status !== "active") redirect("/dashboard");
  return { supabase, userId, role: profile.role };
}

export async function createAssignment(formData: FormData) {
  const { supabase, userId, role } = await activeAccount();
  if (!staffRoles.includes(role)) redirect("/dashboard/learning?error=role");
  const offeringId = String(formData.get("course_offering_id") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const instructions = String(formData.get("instructions") ?? "").trim();
  const dueValue = String(formData.get("due_at") ?? "");
  const dueAt = dueValue ? new Date(`${dueValue}+05:00`) : null;
  if (!idPattern.test(offeringId) || !title || title.length > 160 || instructions.length > 12000 || (dueValue && (!dueAt || Number.isNaN(dueAt.valueOf())))) {
    redirect("/dashboard/learning?error=assignment");
  }
  const { error } = await supabase.from("course_assignments").insert({
    course_offering_id: offeringId,
    title,
    instructions,
    due_at: dueAt?.toISOString() ?? null,
    created_by: userId,
  });
  if (error) redirect("/dashboard/learning?error=save");
  revalidatePath("/dashboard/learning");
  redirect("/dashboard/learning?posted=assignment");
}

export async function submitAssignment(formData: FormData) {
  const { supabase, userId } = await activeAccount();
  const assignmentId = String(formData.get("assignment_id") ?? "");
  const responseText = String(formData.get("response_text") ?? "").trim();
  const rawUrl = String(formData.get("submission_url") ?? "").trim();
  let submissionUrl: string | null = null;
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (!["https:", "http:"].includes(parsed.protocol)) throw new Error("scheme");
      submissionUrl = parsed.toString();
    } catch {
      redirect("/dashboard/learning?error=url");
    }
  }
  if (!idPattern.test(assignmentId) || responseText.length < 1 || responseText.length > 12000 || (submissionUrl && submissionUrl.length > 2048)) {
    redirect("/dashboard/learning?error=submission");
  }
  const { error } = await supabase.from("course_assignment_submissions").upsert({
    assignment_id: assignmentId,
    student_id: userId,
    response_text: responseText,
    submission_url: submissionUrl,
  }, { onConflict: "assignment_id,student_id" });
  if (error) redirect("/dashboard/learning?error=late");
  revalidatePath("/dashboard/learning");
  redirect("/dashboard/learning?posted=submission");
}

export async function gradeAssignment(formData: FormData) {
  const { supabase, userId, role } = await activeAccount();
  if (!['faculty', 'admin'].includes(role)) redirect("/dashboard/learning?error=role");
  const submissionId = String(formData.get("submission_id") ?? "");
  const score = Number(formData.get("score"));
  const outOf = Number(formData.get("out_of"));
  const feedba