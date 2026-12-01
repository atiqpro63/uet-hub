import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { approveDepartmentMember, assignFaculty, createClassOffering } from "./actions";

type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function errorMessage(error: string | undefined) {
  if (error === "course") return "Enter a valid course, term, and section.";
  if (error === "term") return "The academic term could not be saved.";
  if (error === "offering") return "The course section could not be created.";
  if (error === "approval") return "The account could not be approved. Refresh and try again.";
  if (error === "roster") return "This student does not match the saved roster and student UET email.";
  if (error === "enrollment") return "The student could not be added to this course section.";
  if (error === "representative") return "That course already has a different CR or GR assigned.";
  if (error === "staff-email") return "Verify the staff member's exact name and official @uet.edu.pk address.";
  if (error === "faculty") return "The faculty assignment could not be saved. Check the selected account and section.";
  return null;
}

export default async function AdminPage({ searchParams }: PageProps<"/dashboard/admin">) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) redirect("/login");
  const { data: profile } = await supabase.from("department_profiles")
    .select("role, account_status").eq("id", userId).maybeSingle();
  if (profile?.role !== "admin" || profile.account_status !== "active") redirect("/dashboard");

  const [pendingResult, rosterResult, offeringsResult, facultyResult] = await Promise.all([
    supabase.from("department_profiles")
      .select("id, email, registration_no, full_name, created_at")
      .eq("account_status", "pending").order("created_at", { ascending: true }),
    supabase.from("department_roster").select("registration_no, legacy_role"),
    supabase.from("course_offerings")
      .select("id, section_name, faculty_id, course:department_courses!inner(course_code, title), term:academic_terms!inner(name)")
      .order("section_name"),
    supabase.from("department_profiles").select("id, full_name, email")
      .eq("role", "faculty").eq("account_status", "active").order("full_name"),
  ]);
  const legacyRoleByRegistration = new Map((rosterResult.data ?? []).map((entry) => [entry.registration_no, entry.legacy_role]));
  const flash = errorMessage(typeof params.error === "string" ? params.error : undefined);

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div><span className="eyebrow"><span className="eyebrow-dot" /> DEPARTMENT ADMIN</span><h1>Manage department access.</h1></div>
        <p>Set up course sections, verify account requests, assign faculty, and appoint each section’s CR/GR. University LMS registration remains the official course record.</p>
      </div>
      {params.created === "1" && <p className="notice success-notice" role="status">Course section saved.</p>}
      {params.approved === "student" && <p className="notice success-notice" role="status">Student or representative approved and enrolled in the section.</p>}
      {params.approved === "fac