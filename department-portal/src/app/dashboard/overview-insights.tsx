import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import DailyBrief from "./daily-brief";

function one<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}

export async function AttendanceWarnings({ registration, role }: { registration: string | null; role: string }) {
  if (!registration || !["student", "cr", "gr"].includes(role)) return null;
  const supabase = await createClient();
  const { data: records } = await supabase.from("imported_class_attendance")
    .select("course_offering_id, status, offering:course_offerings!inner(course:department_courses!inner(course_code, title))")
    .eq("registration_no", registration);
  const counts = new Map<string, { code: string; title: string; present: number; absent: number }>();
  for (const record of records ?? []) {
    const course = one(one(record.offering)?.course);
    const entry = counts.get(record.course_offering_id) ?? {
      code: course?.course_code ?? "Course", title: course?.title ?? "Class attendance", present: 0, absent: 0,
    };
    if (record.status === "present") entry.present += 1;
    if (record.status === "absent") entry.absent += 1;
    counts.set(record.course_offering_id, entry);
  }
  const warnings = Array.from(counts.values()).filter((item) =>
    item.present + item.absent > 0 && item.present / (item.present + item.absent) < 0.75
  );
  if (!warnings.length) return null;
  return <section className="attendance-warning-list" aria-labelledby="attendance-warning-title">
    <div className="notice error-notice" role="alert">
      <strong id="attendance-warning-title">Attendance below 75% — review these subjects</strong>
      <ul>{warnings.map((item) => <li key={item.code + item.title}>
        {item.code} · {item.title}: {(100 * item.present / (item.present + item.absent)).toFixed(1)}% ({item.present} present, {item.absent} absent).{" "}
        <Link href="/dashboard/attendance" prefetch={false}>View your dates and monthly breakdown →</Link>
      </li>)}</ul>
    </div>
  </section>;
}

export async function DailyOverview({ userId }: { userId: string }) {
  const supabase = await createClient();
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "Asia/Karachi" }).format(new Date());
  const dayNumber = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].indexOf(weekday);
  const [{ data: slots }, { data: enrollments }] = await Promise.all([
    supabase.from("class_timetable_slots").select("id, starts_at, ends_at, course_name, course_code, room, instructor")
      .eq("day_of_week", dayNumber).order("starts_at"),
    supabase.from("course_enrollments").select("course_offering_id").eq("student_id", userId),
  ]);
  const ids = (enrollments ?? []).map((entry) => entry.course_offering_id);
  const tasks = ids.length ? await supabase.from("course_offerings")
    .select("id, course:department_courses!inner(course_code), assignments:course_assignments(title, due_at, submissions:course_assignment_submissions(student_id)), quizzes:course_quizzes(title, opens_at, closes_at, attempts:course_quiz_attempts(student_id))")
    .in("id", ids) : { data: [] };
  const now = Date.now();
  const deadlines: { title: string; code: string; kind: string; due: string }[] = [];
  for (const offering of tasks.data ?? []) {
    const course = one(offering.course);
    for (const assignment of offering.assignments ?? []) {
      if (assignment.due_at && new Date(assignment.due_at).getTime() >= now
        && !(assignment.submissions ?? []).some((item) => item.student_id === userId)) {
        deadlines.push({ title: assignment.title, code: course?.course_code ?? "Class", kind: "Assignment", due: assignment.due_at });
      }
    }
    for (const quiz of offering.quizzes ?? []) {
      if (new Date(quiz.closes_at).getTime() >= now
        && !(quiz.attempts ?? []).some((item) => item.student_id === userId)) {
        deadlines.push({ title: quiz.title, code: course?.course_code ?? "Class", kind: "Quiz", due: quiz.closes_at });
      }
    }
  }
  deadlines.sort((a, b) => a.due.localeCompare(b.due));
  return <DailyBrief weekday={weekday} slots={slots ?? []} deadlines={deadlines.slice(0, 5)} />;
}

export function DailyOverviewLoading() {
  return <section className="daily-brief" aria-busy="true" aria-label="Loading daily information">
    {[0, 1].map((item) => <div className="brief-card loading-placeholder" key={item}>
      <span /><span /><span />
    </div>)}
  </section>;
}
