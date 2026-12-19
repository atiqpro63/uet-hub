import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

const destinations = [
  { number: "01", eyebrow: "YOUR RECORD", title: "Attendance", description: "Review attendance records and, where permitted, manage class sessions.", href: "/dashboard/attendance", action: "Open attendance" },
  { number: "02", eyebrow: "WEEKLY PLAN", title: "Timetable", description: "Find your scheduled classes, course codes, instructors, and rooms.", href: "/dashboard/timetable", action: "View timetable" },
  { number: "03", eyebrow: "DS CLASS BOARD", title: "Updates & resources", description: "Catch important announcements and access shared study material.", href: "/dashboard/updates", action: "Browse updates" },
  { number: "04", eyebrow: "LEARNING SPACE", title: "Assignments & quizzes", description: "Keep track of coursework, submit responses, and review due work.", href: "/dashboard/learning", action: "Open classwork" },
];

const tileIcons: Record<string, string> = {
  "01": "M8 3v3m8-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm3 9 2 2 4-4",
  "02": "M4 8h16M8 3v4m8-4v4M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2 7h3m2 0h3m-8 4h3",
  "03": "M4 5.5c3-1 6 0 8 2 2-2 5-3 8-2v13c-3-1-6 0-8 2-2-2-5-3-8-2v-13Zm8 2v13",
  "04": "M8 4h8m-6-2h4v4h-4V2Zm-2 2H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2m-9 9 2 2 5-5",
};

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) return null;

  const [{ data: profile }, { data: offerings }] = await Promise.all([
    supabase.from("department_profiles").select("full_name, registration_no, role").eq("id", userId).maybeSingle(),
    supabase.from("course_offerings").select("id, section_name"),
  ]);

  const courseCount = offerings?.length ?? 0;
  const firstName = profile?.full_name?.trim().split(/\s+/)[0] || "there";
  const ownAttendance = profile?.registration_no && ["student", "cr", "gr"].includes(profile.role)
    ? await supabase.from("imported_class_attendance")
      .select("course_offering_id, status, offering:course_offerings!inner(course:department_courses!inner(course_code, title))")
      .eq("registration_no", profile.registration_no)
    : { data: [] };
  const attendanceByCourse = new Map<string, { code: string; title: string; present: number; absent: number }>();
  for (const record of ownAttendance.data ?? []) {
    const offering = Array.isArray(record.offering) ? record.offering[0] : record.offering;
    const course = Array.isArray(offering?.course) ? offering.course[0] : offering?.course;
    const counts = attendanceByCourse.get(record.course_offering_id) ?? {
      code: course?.course_code ?? "Course", title: course?.title ?? "Class attendance", present: 0, absent: 0,
    };
    if (record.status === "present") counts.present += 1;
    if (record.status === "absent") counts.absent += 1;
    attendanceByCourse.set(record.course_offering_id, counts);
  }
  const attendanceWarnings = Array.from(attendanceByCourse.values()).filter((item) =>
    item.present + item.absent > 0 && item.present / (item.present + item.absent) < 0.75
  );
  return (
    <section className="dashboard-page dashboard-overview">
      <div className="dashboard-welcome">
        <div className="dashboard-welcome-copy">
          <span className="eyebrow"><span className="eyebrow-dot" /> YOUR DS CLASS PORTAL</span>
          <h1>Good to see you, <em>{firstName}.</em></h1>
          <p>Your Data Science class essentials, organized in one place. Pick up where you left off.</p>
        </div>
        <div className="dashboard-welcome-art" aria-hidden="true">
          <span className="welcome-orbit welcome-orbit-outer" />
          <span className="welcome-orbit welcome-orbit-inner" />
          <span className="welcome-logo"><img src="/brand-mark.svg" alt="" /></span>
        </div>
      </div>

      {attendanceWarnings.length > 0 && (
        <section className="attendance-warning-list" aria-labelledby="attendance-warning-title">
          <div className="notice error-notice" role="alert">
            <strong id="attendance-warning-title">Attendance below 75% — review these subjects</strong>
            <ul>{attendanceWarnings.map((item) => (
              <li key={item.code + item.title}>{item.code} · {item.title}: {(100 * item.present / (item.present + item.absent)).toFixed(1)}% ({item.present} present, {item.absent} absent). <Link href="/dashboard/attendance">View your dates and monthly breakdown →</Link></li>
            ))}</ul>
          </div>
        </section>
      )}

      <div className="dashboard-overview-layout">
        <div className="dashboard-main-content">
          <div className="dashboard-section-heading">
            <div><span className="dashboard-section-kicker">YOUR WORKSPACE</span><h2>Quick access</h2></div>
            <span className="dashboard-section-aside">Choose a space to continue <span aria-hidden="true">↘</span></span>
          </div>
          <div className="dashboard-grid dashboard-action-grid">
            {destinations.map((item) => (
              <Link className="dashboard-tile dashboard-action-tile" href={item.href} key={item.href}>
                <div className="dashboard-tile-top">
                  <span className="dashboard-tile-label">
                    <span className="dashboard-tile-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={tileIcons[item.number]} /></svg>
                    </span>
                    <span>{item.eyebrow}</span>
                  </span>
                  <span className="dashboard-tile-arrow" aria-hidden="true">↗</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                <span className="dashboard-tile-action">{item.action} <span aria-hidden="true">→</span></span>
              </Link>
            ))}
          </div>
        </div>

        <aside className="dashboard-side-panel" aria-label="Account overview">
          <span className="dashboard-section-kicker">AT A GLANCE</span>
          <h2>Your portal</h2>
          <div className="dashboard-stat">
            <span>COURSE SECTIONS VISIBLE</span>
            <strong>{courseCount}</strong>
            <small>{courseCount === 1 ? "section currently visible to your account" : "sections currently visible to your account"}</small>
          </div>
          <div className="dashboard-profile-detail"><span>ACCOUNT ROLE</span><strong>{profile?.role ?? "Member"}</strong></div>
          <div className="dashboard-profile-detail"><span>REGISTRATION</span><strong>{profile?.registration_no || "Not provided"}</strong></div>
          <div className="dashboard-side-note"><span className="dashboard-side-note-dot" /><p>Official course registration remains managed through the university LMS.</p></div>
        </aside>
      </div>
    </section>
  );
}
