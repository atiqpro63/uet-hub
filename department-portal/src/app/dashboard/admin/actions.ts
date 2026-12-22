"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function requireAdministrator() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) redirect("/login");
  const { data: profile } = await supabase.from("department_profiles")
    .select("role, account_status").eq("id", userId).maybeSingle();
  if (!profile || !["admin","owner"].includes(profile.role) || profile.account_status !== "active") redirect("/dashboard");
  return { supabase, userId };
}

export async function createClassOffering(formData: FormData) {
  const { supabase } = await requireAdministrator();
  const termName = String(formData.get("term_name") ?? "").trim();
  const startsOn = String(formData.get("starts_on") ?? "");
  const endsOn = String(formData.get("ends_on") ?? "");
  const courseCode = String(formData.get("course_code") ?? "").trim().toUpperCase();
  const courseTitle = String(formData.get("course_title") ?? "").trim();
  const creditHours = Number(formData.get("credit_hours"));
  const sectionName = String(formData.get("section_name") ?? "").trim().toUpperCase();
  const programCode = String(formData.get("program_code") ?? "").trim().toUpperCase();
  const cohortYear = Number(formData.get("cohort_year"));
  if (!termName || termName.length > 80 || !/^\d{4}-\d{2}-\d{2}$/.test(startsOn) || !/^\d{4}-\d{2}-\d{2}$/.test(endsOn) || endsOn < startsOn || !/^[A-Z0-9-]{2,20}$/.test(courseCode) || !courseTitle || courseTitle.length > 120 || !Number.isFinite(creditHours) || creditHours < 0.5 || creditHours > 6 || !sectionName || sectionName.length > 20 || programCode !== "DS" || !Number.isInteger(cohortYear) || cohortYear < 2000 || cohortYear > 2099) {
    redirect("/dashboard/admin?error=course");
  }

  const { data: term, error: termError } = await supabase.from("academic_terms")
    .upsert({ name: termName, starts_on: startsOn, ends_on: endsOn, is_current: true }, { onConflict: "name" })
    .select("id").single();
  if (termError || !term) redirect("/dashboard/admin?error=term");

  const { data: course, error: courseError } = await supabase.from("department_courses")
    .upsert({ course_code: courseCode, title: courseTitle, credit_hours: creditHours, is_active: true }, { onConflict: "course_code" })
    .select("id").single();
  if (courseError || !course) redirect("/dashboard/admin?error=course");

  const { error: offeringError } = await supabase.from("course_offerings")
    .upsert({ course_id: course.id, term_id: term.id, section_name: sectionName, program_code: programCode, cohort_year: cohortYear }, { onConflict: "course_id,term_id,section_name,program_code,cohort_year", ignoreDuplicates: true });
  if (offeringError) redirect("/dashboard/admin?error=offering");

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard/attendance");
  revalidatePath("/dashboard/timetable");
  revalidatePath("/dashboard/enroll");
  redirect("/dashboard/admin?created=1");
}

export async function approveDepartmentMember(formData: FormData) {
  const { supabase } = await requireAdministrator();
  const memberId = String(formData.get("student_id") ?? "");
  const offeringId = String(formData.get("course_offering_id") ?? "");
  const requestedRole = String(formData.get("role") ?? "student");
  if (!/^[0-9a-f-]{36}$/i.test(memberId) || !["student", "cr", "gr", "faculty"].includes(requestedRole)) {
    redirect("/dashboard/admin?error=approval");
  }

  const { data: pending } = await supabase.from("department_profiles")
    .select("id, email, registration_no, account_status")
    .eq("id", memberId).maybeSingle();
  if (!pending || pending.account_status !== "pending" || !pending.email) redirect("/dashboard/admin?error=approval");

  if (requestedRole === "faculty") {
    // A department admin must invite the faculty member and verify their identity
    // and official address before submitting this approval.
    const verifiedName = String(formData.get("verified_name") ?? "").trim().replace(/\s+/g, " ");
    if (!pending.email.toLowerCase().endsWith("@uet.edu.pk") || pending.email.toLowerCase().endsWith("@student.uet.edu.pk") || verifiedName.length < 3 || verifiedName.length > 120) redirect("/dashboard/admin?error=staff-email");
    const { error } = await supabase.from("department_profiles")
      .update({ role: "faculty", account_status: "active", full_name: verifiedName })
      .eq("id", memberId).eq("account_status", "pending");
    if (error) redirect("/dashboard/admin?error=approval");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/admin");
    redirect("/dashboard/admin?approved=faculty");
  }

  if (!pending.registration_no || !/^20\d{2}-DS-\d{3}$/.test(pending.registration_no)) redirect("/dashboard/admin?error=roster");
  const { data: rosterMatch } = await supabase.from("department_roster")
    .select("registration_no")
    .eq("registration_no", pending.registration_no)
    .eq("university_email", pending.email)
    .maybeSingle();
  if (!rosterMatch) redirect("/dashboard/admin?error=roster");

  if (requestedRole === "cr" || requestedRole === "gr") {
    if (!/^[0-9a-f-]{36}$/i.test(offeringId)) redirect("/dashboard/admin?error=offering");
    const { data: offering } = await supabase.from("course_offerings")
      .select("id, cr_id, gr_id").eq("id", offeringId).maybeSingle();
    if (!offering) redirect("/dashboard/admin?error=offering");
    const representativeField = requestedRole === "cr" ? "cr_id" : "gr_id";
    const assignedRepresentative = offering[representativeField];
    if (assignedRepresentative && assignedRepresentative !== memberId) redirect("/dashboard/admin?error=representative");

    const { error: enrollmentError } = await supabase.from("course_enrollments")
      .upsert({ course_offering_id: offeringId, student_id: memberId }, { onConflict: "course_offering_id,student_id" });
    if (enrollmentError) redirect("/dashboard/admin?error=enrollment");
    const { error: assignmentError } = await supabase.from("course_offerings")
      .update({ [representativeField]: memberId }).eq("id", offeringId);
    if (assignmentError) redirect("/dashboard/admin?error=representative");
  }

  const { error: profileError } = await supabase.from("department_profiles")
    .update({ role: requestedRole, account_status: "active" }).eq("id", memberId);
  if (profileError) redirect("/dashboard/admin?error=approval");

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard/attendance");
  revalidatePath("/dashboard/timetable");
  redirect("/dashboard/admin?approved=student");
}


export async function configureOffering(formData: FormData) {
  const { supabase } = await requireAdministrator();
  const offeringIds = [...new Set(formData.getAll("course_offering_id").map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id)))];
  const cohortYear = Number(formData.get("cohort_year"));
  if (!offeringIds.length || !Number.isInteger(cohortYear) || cohortYear < 2000 || cohortYear > 2099) redirect("/dashboard/admin?error=program");

  const { data: existing, error: readError } = await supabase.from("course_offerings")
    .select("id, program_code")
    .in("id", offeringIds)
    .eq("program_code", "DS");
  if (readError || !existing || existing.length !== offeringIds.length) redirect("/dashboard/admin?error=program");

  for (const offering of existing) {
    const { error } = await supabase.from("course_offerings")
      .update({ cohort_year: cohortYear }).eq("id", offering.id);
    if (error) redirect("/dashboard/admin?error=program");
  }
  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard/enroll");
  redirect("/dashboard/admin?mapped=1");
}

export async function assignFaculty(formData: FormData) {
  const { supabase } = await requireAdministrator();
  const offeringIds = [...new Set(formData.getAll("course_offering_id").map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id)))];
  const facultyId = String(formData.get("faculty_id") ?? "");
  if (!offeringIds.length || (facultyId && !/^[0-9a-f-]{36}$/i.test(facultyId))) redirect("/dashboard/admin?error=faculty");
  if (facultyId) {
    const { data: faculty } = await supabase.from("department_profiles")
      .select("id").eq("id", facultyId).eq("role", "faculty").eq("account_status", "active").maybeSingle();
    if (!faculty) redirect("/dashboard/admin?error=faculty");
  }
  const { data: offerings, error: readError } = await supabase.from("course_offerings")
    .select("id").in("id", offeringIds).eq("program_code", "DS");
  if (readError || !offerings || offerings.length !== offeringIds.length) redirect("/dashboard/admin?error=faculty");
  for (const offering of offerings) {
    const { error } = await supabase.from("course_offerings")
      .update({ faculty_id: facultyId || null }).eq("id", offering.id);
    if (error) redirect("/dashboard/admin?error=faculty");
  }
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard/timetable");
  redirect("/dashboard/admin?faculty=1");
}


export async function approveStudentSubjects(formData: FormData) {
  const { supabase } = await requireAdministrator();
  const studentId = String(formData.get("student_id") ?? "");
  const offeringIds = [...new Set(formData.getAll("course_offering_id").map(String))];
  if (!/^[0-9a-f-]{36}$/i.test(studentId) || !offeringIds.length || offeringIds.length > 100
    || offeringIds.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) {
    redirect("/dashboard/admin?error=subjects");
  }

  const { data: student } = await supabase.from("department_profiles")
    .select("registration_no").eq("id", studentId)
    .eq("account_status", "active").in("role", ["student", "cr", "gr"]).maybeSingle();
  const cohort = student?.registration_no?.match(/^(20\d{2})-DS-\d{3}$/);
  if (!cohort) redirect("/dashboard/admin?error=subjects");

  const { data: offerings, error: offeringError } = await supabase.from("course_offerings")
    .select("id, term:academic_terms!inner(is_current)")
    .in("id", offeringIds).eq("program_code", "DS")
    .eq("cohort_year", Number(cohort[1])).eq("term.is_current", true);
  if (offeringError || !offerings || offerings.length !== offeringIds.length) {
    redirect("/dashboard/admin?error=subjects");
  }

  const { error } = await supabase.from("course_enrollments").upsert(
    offeringIds.map((id) => ({ course_offering_id: id, student_id: studentId })),
    { onConflict: "course_offering_id,student_id", ignoreDuplicates: true },
  );
  if (error) redirect("/dashboard/admin?error=subjects");

  for (const path of ["/dashboard", "/dashboard/admin", "/dashboard/enroll", "/dashboard/courses", "/dashboard/attendance", "/dashboard/timetable"]) {
    revalidatePath(path);
  }
  redirect("/dashboard/admin?subjects=1");
}
