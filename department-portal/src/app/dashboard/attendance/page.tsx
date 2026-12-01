import { createClient } from "@/lib/supabase/server";
import { createClassSession, saveSessionAttendance, submitAttendancePin } from "./actions";

type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function messageFor(error: string | undefined) {
  if (error === "session") return "Could not open the class session. Check that you are assigned to this course.";
  if (error === "save") return "Attendance could not be saved. Your course assignment may have changed.";
  if (error === "role") return "Only assigned course staff can record attendance.";
  if (error === "empty") return "No attendance rows were submitted.";
  if (error === "incomplete") return "Choose a status for every student on the approved roster before saving.";
  if (error === "pin") return "That attendance code was not accepted. Check the four digits, session time, and your class enrollment. Five incorrect tries will lock that session until it expires.";
  return null;
}

export default async function AttendancePage({ searchParams }: PageProps<"/dashboard/attendance">) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) return null;

  const { data: profile } = await supabase
    .from("department_profiles")
    .select("role, account_status")
    .eq("id", userId)
    .maybeSingle();
  if (profile?.account_status !== "active") return null;

  const flash = messageFor(typeof params.error === "string" ? params.error : undefined);
  const isStaff = ["faculty", "cr", "gr", "admin"].includes(profile.role);
  const { data: enrollments } = await supabase.from("course_enrollments")
    .select("course_offering_id").eq("student_id", userId);
  const enrolledOfferingIds = (enrollments ?? []).map((entry) => entry.course_offering_id);
  const liveSessionsResult = enrolledOfferingIds.length ? await supabase.from("class_sessions")
    .select("id, session_date, starts_at, ends_at, offering:course_offerings!inner(section_name, course:department_courses!inner(course_code, title))")
    .in("course_offering_id", enrolledOfferingIds)
    .gt("ends_at", new Date().toISOString()).order("ends_at") : { data: [] };

  if (!isStaff) {
    const [{ data: sessions }, { data: records }] = await Promise.all([
      enrolledOfferingIds.length ? supabase.from("class_sessions")
        .select("id").in("course_offering_id", enrolledOfferingIds)
        .not("ends_at", "is", null).lte("ends_at", new Date().toISOString()) : Promise.resolve({ data: [] }),
      supabase.from("class_attendance")
        .select("id, status, marked_at, session:class_sessions!inner(session_date, offering:course_offerings!inner(section_name, course:department_courses!inner(course_code, title)))")
        .eq("student_id", userId).order("marked_at", { ascending: false }),
    ]);
    const summary = (records ?? []).reduce((counts, record) => {
      counts[record.status] = (counts[record.status] ?? 0) + 1;
      return counts;
    }, {} as Record<string, number>);
    const completedCount = sessions?.length ?? 0;
    const attended = (summary.present ?? 0) + (summary.late ?? 0);
    const unmarked = Math.max(0, completedCount - (records?.length ?? 0));

    return (
      <section className="dashboard-page">
        <div className="dashboard-header">
    