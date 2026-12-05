import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { saveCourseSelection } from "./actions";
import styles from "./enroll.module.css";

type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null {
  return Array.isArray(value) ? value[0] ?? null : value;
}

export default async function EnrollPage({ searchParams }: PageProps<"/dashboard/enroll">) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase.from("department_profiles")
    .select("registration_no, role, account_status")
    .eq("id", userId).maybeSingle();
  if (profile?.account_status !== "active") redirect("/dashboard");
  if (!["student", "cr", "gr"].includes(profile.role)) redirect("/dashboard");

  const match = profile.registration_no?.match(/^(20\d{2})-([A-Z]{2,3})-\d{3}$/);
  if (!match) {
    return <section className="dashboard-page"><div className="empty-state"><h1>Registration details needed</h1><p>Your approved profile needs a valid university registration number before subjects can be matched to your class. Please contact the department administrator.</p></div></section>;
  }
  const cohortYear = Number(match[1]);
  const programCode = match[2];

  const [{ data: offerings }, { data: existing }] = await Promise.all([
    supabase.from("course_offerings")
      .select("id, section_name, instructor_name, course:department_courses!inner(course_code, title), term:academic_terms!inner(name, is_current)")
      .eq("program_code", programCode)
      .eq("cohort_year", cohortYear)
      .eq("term.is_current", true)
      .order("section_name"),
    supabase.from("course_enrollments").select("course_offering_id").eq("student_id", userId),
  ]);

  const enrolledIds = new Set((existing ?? []).map((entry) => entry.course_offering_id));
  const courses = (offerings ?? []).map((offering) => ({
    id: offering.id,
    section: offering.section_name,
    instructor: offering.instructor_name || "Instructor to be assigned",
    term: one(offering.term)?.name ?? "Current term",
    course: one(offering.course),
    enrolled: enrolledIds.has(offering.id),
  })).filter((entry) => entry.course);

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div><span className="eyebrow"><span className="eyebrow-dot" /> SUBJECT REGISTRATION</span><h1>Choose your subjects.</h1></div>
        <p>Only subjects for {programCode} · {cohortYear} are shown. Select every subject you attend this term.</p>
      </div>
      {params.saved === "1" && <p className="notice success-notice" role="status">Your subject selection has been saved. Your name is now added to each selected class roster.</p>}
      {params.error === "save" && <p className="notice error-notice" role="alert">We could not save your selection. Please try again or contact the department administrator.</p>}
      {courses.length ? (
        <form action={saveCourseSelection}>
          <div className={styles.grid}>
            {courses.map((item) => (
              <label className={styles.card} key={item.id}>
                <input type="checkbox" name="course_offering_id" value={item.id} defaultChecked={item.enrolled} disabled={item.enrolled} />
                <span className={styles.cardBody}>
                  <span className={styles.cardTop}><strong>{item.course?.course_code}</strong><span>{item.enrolled ? "Already enrolled" : `Section ${item.section}`}</span></span>
                  <span className={styles.courseTitle}>{item.course?.title}</span>
                  <span className={styles.detail}><span>Instructor</span><strong>{item.instructor}</strong></span>
                  <span className={styles.detail}><span>Session</span><strong>{item.term}</strong></span>
                  <span className={styles.detail}><span>Class</span><strong>{programCode} · {cohortYear} · {item.section}</strong></span>
                </span>
              </label>
            ))}
          </div>
          <div className={styles.submitRow}><p>Existing enrollments are kept. New selections are added to the relevant course rosters.</p><button className="button button-primary" type="submit">Save my subjects <span aria-hidden="true">→</span></button></div>
        </form>
      ) : (
        <div className="empty-state"><span className="empty-icon">▦</span><h2>Subjects are not configured for your class yet</h2><p>Your account is identified as {programCode} · {cohortYear}. The administrator needs to assign the correct program and cohort to the current course sections before they appear here.</p></div>
      )}
    </section>
  );
}
