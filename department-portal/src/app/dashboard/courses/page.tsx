import styles from "./courses.module.css";
import { createClient } from "@/lib/supabase/server";

type Related<T> = T | T[] | null;

type CourseRow = {
  id: string;
  section_name: string;
  instructor_name: string | null;
  term: Related<{ name: string }>;
  course: Related<{ course_code: string; title: string }>;
};

function one<T>(value: Related<T>): T | null {
  return Array.isArray(value) ? value[0] ?? null : value;
}

export default async function CoursesPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) return null;

  const { data: profile } = await supabase.from("department_profiles")
    .select("role").eq("id", userId).maybeSingle();
  const isStudent = ["student", "cr", "gr"].includes(profile?.role ?? "");
  const { data: enrollments } = isStudent
    ? await supabase.from("course_enrollments").select("course_offering_id").eq("student_id", userId)
    : { data: null };
  const enrolledIds = (enrollments ?? []).map((entry) => entry.course_offering_id);

  const query = supabase.from("course_offerings")
    .select("id, section_name, instructor_name, term:academic_terms(name), course:department_courses!inner(course_code, title)")
    .eq("program_code", "DS")
    .order("section_name");
  const { data } = isStudent
    ? enrolledIds.length ? await query.in("id", enrolledIds) : { data: [] }
    : await query;

  const courses = ((data ?? []) as unknown as CourseRow[]).map((row) => ({
    id: row.id,
    section: row.section_name,
    instructor: row.instructor_name || "Instructor to be assigned",
    term: one(row.term)?.name ?? "Current term",
    course: one(row.course),
  })).filter((row) => row.course);

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div>
          <span className="eyebrow"><span className="eyebrow-dot" /> CLASS CATALOG</span>
          <h1>Your courses.</h1>
        </div>
        <p>Courses and instructors for your class</p>
      </div>

      {courses.length ? (
        <div className={styles.grid}>
          {courses.map((item) => (
            <article className={styles.card} key={item.id}>
              <div className={styles.cardTop}>
                <span className={styles.code}>{item.course?.course_code}</span>
                <span className={styles.section}>Section {item.section}</span>
              </div>
              <h2>{item.course?.title}</h2>
              <dl className={styles.details}>
                <div><dt>Instructor</dt><dd>{item.instructor}</dd></div>
                <div><dt>Semester</dt><dd>{item.term}</dd></div>
              </dl>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <span className="empty-icon" aria-hidden="true">▦</span>
          <h2>No courses published</h2>
          <p>Course sections will appear here when they are added for your class.</p>
        </div>
      )}
    </section>
  );
}

