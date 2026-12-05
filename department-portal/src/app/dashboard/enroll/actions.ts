"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function saveCourseSelection(formData: FormData) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase.from("department_profiles")
    .select("registration_no, role, account_status")
    .eq("id", userId).maybeSingle();
  if (profile?.account_status !== "active" || !["student", "cr", "gr"].includes(profile.role)) redirect("/dashboard");

  const match = profile.registration_no?.match(/^(20\d{2})-([A-Z]{2,3})-\d{3}$/);
  if (!match) redirect("/dashboard/enroll?error=save");
  const cohortYear = Number(match[1]);
  const programCode = match[2];
  const selectedIds = [...new Set(formData.getAll("course_offering_id").map(String))];
  if (!selectedIds.length) redirect("/dashboard/enroll?saved=1");
  if (selectedIds.length > 30 || selectedIds.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) {
    redirect("/dashboard/enroll?error=save");
  }

  const { data: eligible } = await supabase.from("course_offerings")
    .select("id, term:academic_terms!inner(is_current)")
    .in("id", selectedIds)
    .eq("program_code", programCode)
    .eq("cohort_year", cohortYear)
    .eq("term.is_current", true);
  if (!eligible || eligible.length !== selectedIds.length) redirect("/dashboard/enroll?error=save");

  const { data: existing } = await supabase.from("course_enrollments")
    .select("course_offering_id").eq("student_id", userId).in("course_offering_id", selectedIds);
  const alreadyEnrolled = new Set((existing ?? []).map((entry) => entry.course_offering_id));
  const newRows = selectedIds.filter((id) => !alreadyEnrolled.has(id))
    .map((id) => ({ course_offering_id: id, student_id: userId }));
  if (newRows.length) {
    const { error } = await supabase.from("course_enrollments").insert(newRows);
    if (error) redirect("/dashboard/enroll?error=save");
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/enroll");
  revalidatePath("/dashboard/courses");
  revalidatePath("/dashboard/attendance");
  revalidatePath("/dashboard/timetable");
  redirect("/dashboard/enroll?saved=1");
}
