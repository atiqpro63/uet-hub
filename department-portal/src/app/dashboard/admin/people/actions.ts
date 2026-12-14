"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function requireManager() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) redirect("/login");
  const { data: profile } = await supabase.from("department_profiles").select("role,account_status").eq("id",userId).maybeSingle();
  if (!profile || !["admin","owner"].includes(profile.role) || profile.account_status !== "active") redirect("/dashboard");
  return {supabase,userId,isOwner:profile.role === "owner"};
}

export async function sendMemberInvite(formData: FormData) {
  const {supabase} = await requireManager();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const requestedRole = String(formData.get("invite_role") ?? "student");
  const registrationNo = String(formData.get("registration_no") ?? "").trim().toUpperCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !["student","faculty","admin"].includes(requestedRole)) redirect("/dashboard/admin/people?error=invite");
  if (requestedRole === "student") {
    const studentName = String(formData.get("student_name") ?? "").trim().replace(/\s+/g," ");
    if (!/^20\d{2}-DS-\d{3}$/.test(registrationNo) || studentName.length < 2 || studentName.length > 120 || !email.endsWith("@student.uet.edu.pk")) redirect("/dashboard/admin/people?error=invite");
    const {data: roster} = await supabase.from("department_roster").select("registration_no,university_email").eq("registration_no",registrationNo).maybeSingle();
    if (roster && roster.university_email !== email) redirect("/dashboard/admin/people?error=invite");
    if (!roster) {
      const {data: emailUse} = await supabase.from("department_roster").select("registration_no").eq("university_email",email).maybeSingle();
      if (emailUse) redirect("/dashboard/admin/people?error=invite");
      const {error: rosterError} = await supabase.from("department_roster").insert({registration_no:registrationNo,full_name:studentName,university_email:email,legacy_role:"Student"});
      if (rosterError) redirect("/dashboard/admin/people?error=invite");
    }
  }
  if (requestedRole === "faculty" && (!email.endsWith("@uet.edu.pk") || email.endsWith("@student.uet.edu.pk"))) redirect("/dashboard/admin/people?error=invite");
  const siteUrl = process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : process.env.NEXT_PUBLIC_SITE_URL ?? "https://uet-hub-omega.vercel.app";
  const {error} = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${siteUrl}/auth/callback`,
      data: requestedRole === "student" ? {registration_no:registrationNo} : {},
    },
  });
  if (error) redirect("/dashboard/admin/people?error=invite");
  redirect("/dashboard/admin/people?invited=1");
}

export async function updateDepartmentMember(formData: FormData) {
  const {supabase,userId,isOwner} = await requireManager();
  const memberId = String(formData.get("member_id") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim().replace(/\s+/g," ");
  const status = String(formData.get("account_status") ?? "");
  const requestedRole = String(formData.get("role") ?? "");
  const registrationNo = String(formData.get("registration_no") ?? "").trim().toUpperCase();
  if (!/^[0-9a-f-]{36}$/i.test(memberId) || fullName.length < 2 || fullName.length > 120 || !["active","suspended","pending"].includes(status)) redirect("/dashboard/admin/people?error=member");
  if (memberId === userId && status !== "active") redirect("/dashboard/admin/people?error=self");
  const {data: target} = await supabase.from("department_profiles").select("id,role,email,account_status,registration_no").eq("id",memberId).maybeSingle();
  const canChangeDepartmentRole = !isOwner && !!target && !["admin","owner"].includes(target.role) && !["admin","owner"].includes(requestedRole);
  const canPromotePendingAdmin = !isOwner && requestedRole === "admin" && target?.account_status === "pending" && !["admin","owner"].includes(target.role);
  if (!target || (target.role !== requestedRole && !isOwner && !canChangeDepartmentRole && !canPromotePendingAdmin)) redirect("/dashboard/admin/people?error=role");
  if (["admin","owner"].includes(target.role) && !isOwner && status !== target.account_status) redirect("/dashboard/admin/people?error=role");
  const allowedRoles = ["student","cr","gr","faculty","admin","owner"];
  if (!allowedRoles.includes(requestedRole)) redirect("/dashboard/admin/people?error=role");
  if (!isOwner && requestedRole === "faculty" && (!target.email?.toLowerCase().endsWith("@uet.edu.pk") || target.email.toLowerCase().endsWith("@student.uet.edu.pk"))) redirect("/dashboard/admin/people?error=role");
  const update: Record<string,string> = {full_name:fullName,account_status:status};
  if (["student","cr","gr"].includes(requestedRole)) {
    if (!/^20\d{2}-DS-\d{3}$/.test(registrationNo)) redirect("/dashboard/admin/people?error=member");
    const {data: roster} = await supabase.from("department_roster").select("registration_no").eq("registration_no",registrationNo).eq("university_email",target.email ?? "").maybeSingle();
    if (!roster) redirect("/dashboard/admin/people?error=member");
    update.registration_no = registrationNo;
  }
  if (isOwner || canChangeDepartmentRole || canPromotePendingAdmin) update.role = requestedRole;
  const {error} = await supabase.from("department_profiles").update(update).eq("id",memberId);
  if (error) redirect("/dashboard/admin/people?error=member");
  revalidatePath("/dashboard"); revalidatePath("/dashboard/admin"); revalidatePath("/dashboard/admin/people");
  redirect("/dashboard/admin/people?saved=1");
}

export async function addStudentCourse(formData: FormData) {
  const {supabase} = await requireManager();
  const studentId = String(formData.get("student_id") ?? "");
  const offeringId = String(formData.get("course_offering_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(studentId) || !/^[0-9a-f-]{36}$/i.test(offeringId)) redirect("/dashboard/admin/people?error=course");
  const {data: student} = await supabase.from("department_profiles").select("id,role,account_status,registration_no").eq("id",studentId).maybeSingle();
  const {data: offering} = await supabase.from("course_offerings").select("id,program_code,cohort_year,term:academic_terms!inner(is_current)").eq("id",offeringId).maybeSingle();
  const term = Array.isArray(offering?.term) ? offering.term[0] : offering?.term;
  if (!student || !["student","cr","gr"].includes(student.role) || student.account_status !== "active" || !offering || !term?.is_current || !student.registration_no) redirect("/dashboard/admin/people?error=course");
  const parts = student.registration_no.match(/^(20\d{2})-([A-Z]{2,3})-\d{3}$/);
  if (!parts || parts[2] !== "DS" || offering.program_code !== "DS" || Number(parts[1]) !== offering.cohort_year) redirect("/dashboard/admin/people?error=course");
  const {error} = await supabase.from("course_enrollments").upsert({student_id:studentId,course_offering_id:offeringId},{onConflict:"course_offering_id,student_id"});
  if (error) redirect("/dashboard/admin/people?error=course");
  revalidatePath("/dashboard/admin/people"); revalidatePath("/dashboard/courses"); revalidatePath("/dashboard/attendance");
  redirect("/dashboard/admin/people?course=1");
}

export async function removeStudentCourse(formData: FormData) {
  const {supabase} = await requireManager();
  const studentId = String(formData.get("student_id") ?? "");
  const offeringId = String(formData.get("course_offering_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(studentId) || !/^[0-9a-f-]{36}$/i.test(offeringId)) redirect("/dashboard/admin/people?error=course");
  const {data: offering} = await supabase.from("course_offerings").select("id").eq("id",offeringId).eq("program_code","DS").maybeSingle();
  if (!offering) redirect("/dashboard/admin/people?error=course");
  const {error} = await supabase.from("course_enrollments").delete().eq("student_id",studentId).eq("course_offering_id",offeringId);
  if (error) redirect("/dashboard/admin/people?error=course");
  revalidatePath("/dashboard/admin/people"); revalidatePath("/dashboard/courses"); revalidatePath("/dashboard/attendance");
  redirect("/dashboard/admin/people?course=1");
}
