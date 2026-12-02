import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) return null;

  const { data: profile } = await supabase
    .from("department_profiles")
    .select("full_name, registration_no, role")
    .eq("id", userId)
    .maybeSingle();
  const { data: offerings } = await supabase
    .from("course_offerings")
    .select("id, section_name, course:department_courses(course_code, title)");

  const courseCount = offerings?.length ?? 0;

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div>
          <span className="eyebrow"><span className="eyebrow-dot" /> YOUR DEPARTMENT PORTAL</span>
          <h1>Welcome, {profile?.full_name?.split(" ")[0] ?? "there"}.</h1>
        </div>
        <p>{profile?.registration_no ?? "Department account"} · {profile?.role ?? "Member"}</p>
      </div>
      <div className="dashboard-grid">
        <Link className="dashboard-tile" href="/dashboard/attendance">
          <span>01 / ATTENDANCE</span>
          <h2>Attendance</h2>
          <p>Check your attendance summary. Assigned CR/GR and faculty can manage their sections.</p>
        </Link>
        <Link className="dashboard-tile" href="/dashboard/timetable">
          <span>02 / SCHEDULE</span>
          <h2>Timetable</h2>
          <p>See your scheduled courses, instructors, and rooms.</p>
        </Link>
        <Link className="dashboard-tile" href="/dashboard/updates">
          <span>03 / DEPARTMENT BOARD</span>
          <h2>Updates & resources</h2>
          <p>Read important course updates and open shared study material.</p>
        </Link>
      <Link className="dashboard-tile" href="/dashboard/learning">
        <span>04 / COURSEWORK</span>
        <h2>Assignments & quizzes</h2>
        <p>Post assignments and quizzes, submit responses, and review due work.</p>
      </Link>
      </div>
      <p className="dashboard-note">{courseCount > 0 ? `${courseCount} course section${courseCount === 1 ? "" : "s"} available to your account. Official course registration stays in the university LMS.` : "Your department information appears after an administrator approves your account and course roster."}</p>
    </section>
  );
}
