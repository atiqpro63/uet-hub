import AttendanceInsights from "./attendance-insights";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createClassSession, saveSessionAttendance, submitAttendancePin } from "./actions";
import AttendanceCourseGroups from "./attendance-course-groups";
import AttendanceCalendar, { type CalendarMark } from "./attendance-calendar";

type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

type AttendanceStatus = "present" | "absent" | "excused";
type ImportedRow = {
  course_offering_id: string;
  registration_no: string;
  session_date: string;
  status: AttendanceStatus;
  offering: Relation<{
    section_name: string;
    course: Relation<{ course_code: string; title: string }>;
  }>;
};

const monthName = (date: string) => new Date(date + "T12:00:00").toLocaleDateString("en-PK", {
  month: "long",
  timeZone: "Asia/Karachi",
});
const displayDate = (date: string) => new Date(date + "T12:00:00").toLocaleDateString("en-PK", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Karachi",
});
const rate = (present: number, absent: number) => present + absent
  ? present / (present + absent)
  : null;
const percentage = (value: number | null) => value === null ? "—" : `${(value * 100).toFixed(1)}%`;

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
    .select("role, account_status, registration_no")
    .eq("id", userId)
    .maybeSingle();
  if (profile?.account_status !== "active") return null;

  const flash = messageFor(typeof params.error === "string" ? params.error : undefined);

  // Owner/admin receives monthly totals from a restricted database function.
  // This route never asks for student-level attendance rows for those roles.
  if (["admin", "owner"].includes(profile.role)) {
    const { data: totals } = await supabase.rpc("get_owner_attendance_summary");
    const rows = Array.isArray(totals) ? totals : [];
    return (
      <section className="dashboard-page attendance-page">
        <div className="dashboard-header">
          <div><span className="eyebrow"><span className="eyebrow-dot" /> ADMINISTRATIVE VIEW</span><h1>Attendance overview.</h1></div>
          <p>Course and month totals only · individual student records are hidden</p>
        </div>
        <AttendanceInsights scope="Class · all recorded months" points={rows.map((row: { course_code: string; course_title: string; month_start: string; present_count: number; absent_count: number; leave_count: number }) => ({
          code: row.course_code, title: row.course_title, month: row.month_start.slice(0, 7),
          present: row.present_count, absent: row.absent_count, leave: row.leave_count,
        }))} />
        {rows.length ? (
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>Course</th><th>Month</th><th>Present</th><th>Absent</th><th>Leave</th><th>Attendance</th></tr></thead>
            <tbody>{rows.map((row: { course_offering_id: string; course_code: string; course_title: string; month_start: string; present_count: number; absent_count: number; leave_count: number; attendance_rate: number | null }) => (
              <tr key={`${row.course_offering_id}-${row.month_start}`}>
                <td>{row.course_code} · {row.course_title}</td><td>{monthName(row.month_start)}</td>
                <td>{row.present_count}</td><td>{row.absent_count}</td><td>{row.leave_count}</td>
                <td>{percentage(row.attendance_rate === null ? null : Number(row.attendance_rate))}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <div className="empty-state"><span className="empty-icon">▦</span><h2>No historical attendance imported</h2><p>Course-level totals will appear after the class attendance records are loaded.</p></div>}
      </section>
    );
  }

  const isStaff = ["faculty", "cr", "gr"].includes(profile.role);
  const { data: enrollments } = await supabase.from("course_enrollments")
    .select("course_offering_id").eq("student_id", userId);
  const enrolledOfferingIds = (enrollments ?? []).map((entry) => entry.course_offering_id);
  const liveSessionsPromise = enrolledOfferingIds.length ? supabase.from("class_sessions")
    .select("id, session_date, starts_at, ends_at, offering:course_offerings!inner(section_name, course:department_courses!inner(course_code, title))")
    .in("course_offering_id", enrolledOfferingIds)
    .gt("ends_at", new Date().toISOString()).order("ends_at") : { data: [] };

  if (!isStaff) {
    const [{ data: sessions }, { data: records }, { data: importedRecords }, liveSessionsResult] = await Promise.all([
      enrolledOfferingIds.length ? supabase.from("class_sessions")
        .select("id").in("course_offering_id", enrolledOfferingIds)
        .not("ends_at", "is", null).lte("ends_at", new Date().toISOString()) : Promise.resolve({ data: [] }),
      supabase.from("class_attendance")
        .select("id, status, marked_at, session:class_sessions!inner(id, session_date, ends_at, offering:course_offerings!inner(section_name, course:department_courses!inner(course_code, title)))")
        .eq("student_id", userId).order("marked_at", { ascending: false }),
      supabase.from("imported_class_attendance")
        .select("course_offering_id, registration_no, session_date, status, offering:course_offerings!inner(section_name, course:department_courses!inner(course_code, title))")
        .order("session_date", { ascending: false }),
      liveSessionsPromise,
    ]);
    const completedSessionIds = new Set((sessions ?? []).map((session) => session.id));
    const completedRecords = (records ?? []).filter((record) => {
      const session = one(record.session);
      return Boolean(session?.ends_at && new Date(session.ends_at).getTime() <= Date.now()
        && completedSessionIds.has(session.id));
    });
    const summary = completedRecords.reduce((counts, record) => {
      counts[record.status] = (counts[record.status] ?? 0) + 1;
      return counts;
    }, {} as Record<string, number>);
    const completedCount = completedSessionIds.size;
    const attended = (summary.present ?? 0) + (summary.late ?? 0);
    const unmarked = Math.max(0, completedCount - completedRecords.length);

    const courseGroups = new Map<string, {
      code: string;
      title: string;
      rows: ImportedRow[];
      present: number;
      absent: number;
      excused: number;
    }>();
    for (const record of (importedRecords ?? []) as ImportedRow[]) {
      const course = one(one(record.offering)?.course);
      const group = courseGroups.get(record.course_offering_id) ?? {
        code: course?.course_code ?? "Course",
        title: course?.title ?? "Class attendance",
        rows: [],
        present: 0,
        absent: 0,
        excused: 0,
      };
      group.rows.push(record);
      group[record.status] += 1;
      courseGroups.set(record.course_offering_id, group);
    }

    const liveCalendarRows: CalendarMark[] = completedRecords.flatMap((record) => {
      const session = one(record.session);
      const course = one(one(session?.offering)?.course);
      return session?.session_date && course?.course_code ? [{
        id: record.id, date: session.session_date, code: course.course_code,
        title: course.title, status: record.status,
      }] : [];
    });
    const liveDates = new Set(liveCalendarRows.map((row) => row.code + row.date));
    const historicalCalendarRows: CalendarMark[] = ((importedRecords ?? []) as ImportedRow[]).flatMap((record) => {
      const course = one(one(record.offering)?.course);
      if (!course || liveDates.has(course.course_code + record.session_date)) return [];
      return [{ id: record.course_offering_id + record.session_date, date: record.session_date,
        code: course.course_code, title: course.title, status: record.status }];
    });
    const calendarRows = [...historicalCalendarRows, ...liveCalendarRows];
    const initialMonth = calendarRows.map((row) => row.date.slice(0, 7)).sort().at(-1)
      ?? new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Karachi" }).slice(0, 7);
    const studentGroups = Array.from(courseGroups.entries()).sort((a, b) => a[1].code.localeCompare(b[1].code));
    const selectedStudentCourse = typeof params.course === "string" && courseGroups.has(params.course)
      ? params.course : studentGroups[0]?.[0];

    return (
      <section className="dashboard-page attendance-page">
        <div className="dashboard-header">
          <div><span className="eyebrow"><span className="eyebrow-dot" /> ATTENDANCE LEDGER</span><h1>Your attendance.</h1></div>
          <p>Only your own record · month-by-month and class dates</p>
        </div>
        {params.pin_saved === "1" && <p className="notice success-notice" role="status">Your attendance is recorded for this class.</p>}
        {flash && <p className="notice error-notice" role="alert">{flash}</p>}
        <div className="attendance-summary" aria-label="Your current term attendance summary">
          <article><span>ATTENDED</span><strong>{attended} / {completedCount}</strong><small>Present or late in live sessions</small></article>
          <article><span>ABSENT</span><strong>{summary.absent ?? 0}</strong><small>Marked absent in live sessions</small></article>
          <article><span>EXCUSED</span><strong>{summary.excused ?? 0}</strong><small>Excused live sessions</small></article>
          <article><span>NOT RECORDED</span><strong>{unmarked}</strong><small>Staff has not saved a mark</small></article>
        </div>
        {liveSessionsResult.data?.length ? <section className="live-session-area"><h2>Open attendance sessions</h2><div className="live-session-grid">{liveSessionsResult.data.map((session) => {
          const offering = one(session.offering);
          const course = one(offering?.course);
          return <article className="live-session-card" key={session.id}><span className="eyebrow">{course?.course_code} · SECTION {offering?.section_name}</span><h3>{course?.title}</h3><p>Started {new Date(session.starts_at).toLocaleTimeString("en-PK", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit" })} · Closes {session.ends_at ? new Date(session.ends_at).toLocaleTimeString("en-PK", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit" }) : "soon"}</p><form action={submitAttendancePin} className="pin-submit-form"><input type="hidden" name="session_id" value={session.id} /><label htmlFor={`pin-${session.id}`}>Four-digit class code</label><input id={`pin-${session.id}`} name="passcode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4}" maxLength={4} placeholder="0000" required /><button className="button button-primary" type="submit">Mark me present <span aria-hidden="true">→</span></button></form></article>;
        })}</div></section> : <p className="empty-inline live-session-empty">No live attendance session is open for your course sections right now.</p>}

        <AttendanceInsights scope="Your historical record" points={((importedRecords ?? []) as ImportedRow[]).map((row) => {
          const course = one(one(row.offering)?.course);
          return { code: course?.course_code ?? "Course", title: course?.title ?? "Class attendance",
            month: row.session_date.slice(0, 7), present: Number(row.status === "present"),
            absent: Number(row.status === "absent"), leave: Number(row.status === "excused") };
        })} />
        <AttendanceCalendar rows={calendarRows} initialMonth={initialMonth} />

        <section className="live-session-area historical-attendance">
          <div className="dashboard-section-heading"><div><span className="dashboard-section-kicker">SEPTEMBER — DECEMBER 2026</span><h2>Subject attendance</h2></div><span className="dashboard-section-aside">Leave and unmarked dates are excluded from the percentage</span></div>
          {studentGroups.length > 0 && <form className="attendance-filter-bar" method="get">
            <label>Subject<select name="course" defaultValue={selectedStudentCourse}>
              {studentGroups.map(([id, group]) => <option key={id} value={id}>{group.code} · {group.title}</option>)}
            </select></label>
            <button className="button button-quiet" type="submit">Show subject</button>
          </form>}
          {studentGroups.length ? studentGroups.filter(([id]) => id === selectedStudentCourse).map(([offeringId, group]) => {
            const months = new Map<string, ImportedRow[]>();
            for (const row of group.rows) {
              const key = row.session_date.slice(0, 7);
              const rows = months.get(key) ?? [];
              rows.push(row);
              months.set(key, rows);
            }
            const overallRate = rate(group.present, group.absent);
            return (
              <article className="course-panel historical-course-panel" key={offeringId}>
                <div className="course-panel-head"><div><span className="eyebrow">{group.code} · DS-26 (Fall)</span><h2>{group.title}</h2></div><strong className="attendance-rate">{percentage(overallRate)}</strong></div>
                <div className="attendance-summary month-attendance-summary">
                  {["2026-09", "2026-10", "2026-11", "2026-12"].map((month) => {
                    const rows = months.get(month) ?? [];
                    const present = rows.filter((row) => row.status === "present").length;
                    const absent = rows.filter((row) => row.status === "absent").length;
                    const leave = rows.filter((row) => row.status === "excused").length;
                    const monthRate = rate(present, absent);
                    return <article key={month}><span>{new Date(month + "-15T12:00:00").toLocaleDateString("en-PK", { month: "long", timeZone: "Asia/Karachi" })}</span><strong>{percentage(monthRate)}</strong><small>{present} present · {absent} absent · {leave} leave</small></article>;
                  })}
                </div>
                {overallRate !== null && overallRate < 0.75 && <p className="notice error-notice" role="alert">Your overall attendance in {group.title} is below 75%. Contact your course staff to review your record.</p>}
                <div className="table-wrap"><table className="data-table">
                  <thead><tr><th>Class date</th><th>Month</th><th>Mark</th></tr></thead>
                  <tbody>{[...group.rows].sort((a, b) => a.session_date.localeCompare(b.session_date)).map((row) => (
                    <tr key={`${row.course_offering_id}-${row.session_date}`}><td>{displayDate(row.session_date)}</td><td>{monthName(row.session_date)}</td><td><span className={`attendance-status attendance-status-${row.status}`}>{row.status === "present" ? "Present" : row.status === "absent" ? "Absent" : "Leave"}</span></td></tr>
                  ))}</tbody>
                </table></div>
              </article>
            );
          }) : <div className="empty-state"><span className="empty-icon">◷</span><h2>No historical attendance records</h2><p>Your approved class attendance will appear by subject as staff records become available.</p></div>}
        </section>

        {completedRecords.length ? (
          <section className="live-session-area"><h2>Live session attendance</h2><div className="table-wrap"><table className="data-table">
            <thead><tr><th>Course</th><th>Section</th><th>Class date</th><th>Status</th></tr></thead>
            <tbody>{completedRecords.map((record) => {
              const session = one(record.session);
              const offering = one(session?.offering);
              const course = one(offering?.course);
              return <tr key={record.id}><td>{course?.course_code} · {course?.title}</td><td>{offering?.section_name}</td><td>{session?.session_date}</td><td><span className={`status-pill status-${record.status}`}>{record.status}</span></td></tr>;
            })}</tbody>
          </table></div></section>
        ) : null}
      </section>
    );
  }

  const { data: allOfferings } = await supabase
    .from("course_offerings")
    .select("id, course_id, program_code, section_name, course:department_courses!inner(course_code, title)")
    .order("section_name");
  const requestedCourse = typeof params.course === "string" ? params.course : "";
  const selectedOffering = (allOfferings ?? []).find((item) => item.id === requestedCourse) ?? allOfferings?.[0];
  const offerings = selectedOffering ? [selectedOffering] : [];
  const historyMonth = typeof params.month === "string" && /^(20\d{2})-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : "";
  const historyPage = Math.max(1, Number.parseInt(typeof params.history_page === "string" ? params.history_page : "1", 10) || 1);

  const offeringIds = (offerings ?? []).map((offering) => offering.id);
  const [rostersResult, allSessionsResult] = offeringIds.length ? await Promise.all([
    supabase.from("course_enrollments")
      .select("course_offering_id, student_id, student:department_profiles!course_enrollments_student_id_fkey(registration_no, full_name)")
      .in("course_offering_id", offeringIds),
    supabase.from("class_sessions")
      .select("id, course_offering_id, session_date, starts_at, ends_at")
      .in("course_offering_id", offeringIds)
      .order("session_date", { ascending: false }),
  ]) : [{ data: [] }, { data: [] }];

  // Fetch marks in batches, respecting the database response limit.
  const sessionIds = (allSessionsResult.data ?? []).map((session) => session.id);
  const allMarks: { session_id: string; student_id: string; status: string }[] = [];
  for (let i = 0; i < sessionIds.length; i += 50) {
    const batch = sessionIds.slice(i, i + 50);
    for (let offset = 0; ; offset += 1000) {
      const { data } = await supabase.from("class_attendance")
        .select("session_id, student_id, status")
        .in("session_id", batch)
        .order("session_id").order("student_id")
        .range(offset, offset + 999);
      allMarks.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
  }
  const marksBySession = new Map<string, typeof allMarks>();
  for (const mark of allMarks) {
    const marks = marksBySession.get(mark.session_id) ?? [];
    marks.push(mark);
    marksBySession.set(mark.session_id, marks);
  }
  const courseSections = await Promise.all((offerings ?? []).map(async (offering) => {
    const roster = (rostersResult.data ?? []).filter((entry) => entry.course_offering_id === offering.id);
    const offeringSessions = (allSessionsResult.data ?? []).filter((session) => session.course_offering_id === offering.id);
    const sessions = await Promise.all(offeringSessions.map(async (session) => {
      const marks = marksBySession.get(session.id) ?? [];
      const { data: pin } = session.ends_at && new Date(session.ends_at).getTime() > Date.now()
        ? await supabase.rpc("get_live_attendance_pin", { target_session: session.id })
        : { data: null };
      return { ...session, marks, livePin: Array.isArray(pin) ? pin[0] : null };
    }));
    const completedSessions = sessions.filter((session) => session.ends_at && new Date(session.ends_at).getTime() <= Date.now());
    const summary = roster.map((entry) => {
      const student = one(entry.student);
      const counts = { present: 0, late: 0, absent: 0, excused: 0 };
      for (const session of completedSessions) {
        const status = session.marks.find((mark) => mark.student_id === entry.student_id)?.status;
        if (status && status in counts) counts[status as keyof typeof counts] += 1;
      }
      return { id: entry.student_id, name: student?.full_name ?? "Student", registration: student?.registration_no ?? "—", ...counts, unmarked: completedSessions.length - counts.present - counts.late - counts.absent - counts.excused };
    });
    return { ...offering, roster, sessions, summary, completedCount: completedSessions.length };
  }));
  const liveSessionsResult = await liveSessionsPromise;

  const isClassRepresentative = ["cr", "gr"].includes(profile.role);
  const historicalRows: ImportedRow[] = [];
  if (isClassRepresentative && selectedOffering) {
    const monthStart = historyMonth ? historyMonth + "-01" : "";
    const monthDate = monthStart ? new Date(monthStart + "T00:00:00Z") : null;
    const monthEnd = monthDate ? new Date(Date.UTC(monthDate.getUTCFullYear(), monthDate.getUTCMonth() + 1, 1)).toISOString().slice(0, 10) : "";
    function historyQuery(start: number, end: number) {
      let query = supabase.from("imported_class_attendance")
        .select("course_offering_id, registration_no, session_date, status, offering:course_offerings!inner(section_name, course:department_courses!inner(course_code, title))", { count: "exact" })
        .eq("course_offering_id", selectedOffering!.id)
        .order("registration_no").order("session_date");
      if (monthStart && monthEnd) query = query.gte("session_date", monthStart).lt("session_date", monthEnd);
      return query.range(start, end);
    }
    const firstPage = await historyQuery(0, 999);
    historicalRows.push(...((firstPage.data ?? []) as ImportedRow[]));
    const total = firstPage.count ?? 0;
    const pages = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(total / 1000) - 1) }, (_, index) => {
      const start = (index + 1) * 1000;
      return historyQuery(start, Math.min(start + 999, total - 1));
    }));
    for (const page of pages) historicalRows.push(...((page.data ?? []) as ImportedRow[]));
  }
  const staffHistory = new Map<string, ImportedRow[]>();
  for (const row of historicalRows) {
    const rows = staffHistory.get(row.course_offering_id) ?? [];
    rows.push(row);
    staffHistory.set(row.course_offering_id, rows);
  }

  return (
    <section className="dashboard-page attendance-page">
      <div className="dashboard-header">
        <div><span className="eyebrow"><span className="eyebrow-dot" /> COURSE STAFF</span><h1>Take attendance.</h1></div>
        <p>Open a short class code or record the roll. CR/GR can review the full class register.</p>
      </div>
      {typeof params.created === "string" && <p className="notice success-notice" role="status">Live session opened. Share the displayed code with students in class.</p>}
      {params.saved === "1" && <p className="notice success-notice" role="status">Attendance saved for this session.</p>}
      {params.pin_saved === "1" && <p className="notice success-notice" role="status">Attendance recorded from the live class code.</p>}
      {flash && <p className="notice error-notice" role="alert">{flash}</p>}
      {allOfferings && allOfferings.length > 0 && <form className="attendance-filter-bar" method="get">
        <label>Course section<select name="course" defaultValue={selectedOffering?.id}>
          {allOfferings.map((item) => {
            const course = one(item.course);
            return <option key={item.id} value={item.id}>{course?.course_code} · {course?.title} · {item.section_name}</option>;
          })}
        </select></label>
        {isClassRepresentative && <label>Register month<input type="month" name="month" defaultValue={historyMonth} /><small>Leave empty for the whole semester</small></label>}
        <button className="button button-quiet" type="submit">Load section</button>
      </form>}
      <AttendanceCourseGroups offerings={courseSections} />
      {isClassRepresentative && selectedOffering && <AttendanceInsights scope="Selected course · historical register" points={historicalRows.map((row) => {
        const course = one(one(row.offering)?.course);
        return { code: course?.course_code ?? "Course", title: course?.title ?? "Class attendance",
          month: row.session_date.slice(0, 7), present: Number(row.status === "present"),
          absent: Number(row.status === "absent"), leave: Number(row.status === "excused") };
      })} />}
      {isClassRepresentative && (
        <section className="live-session-area historical-class-register">
          <div className="dashboard-section-heading"><div><span className="dashboard-section-kicker">DS-26 · FALL 2026</span><h2>Historical class registers</h2></div><span className="dashboard-section-aside">CR/GR access · each student’s dated marks</span></div>
          {courseSections.map((offering) => {
            const course = one(offering.course);
            const rows = staffHistory.get(offering.id) ?? [];
            const students = new Map<string, ImportedRow[]>();
            for (const row of rows) {
              const existing = students.get(row.registration_no) ?? [];
              existing.push(row);
              students.set(row.registration_no, existing);
            }
            const entries = Array.from(students.entries());
            const pages = Math.max(1, Math.ceil(entries.length / 20));
            const currentPage = Math.min(historyPage, pages);
            const pageEntries = entries.slice((currentPage - 1) * 20, currentPage * 20);
            const pageHref = (page: number) => {
              const query = new URLSearchParams({ course: offering.id, history_page: String(page) });
              if (historyMonth) query.set("month", historyMonth);
              return `/dashboard/attendance?${query.toString()}`;
            };
            return (
              <article className="course-panel historical-course-panel" key={`class-${offering.id}`}>
                <div className="course-panel-head"><div><span className="eyebrow">{course?.course_code} · DS-26 (Fall)</span><h2>{course?.title}</h2></div><span>{students.size} students · {rows.length} marked records</span></div>
                {students.size ? <div className="table-wrap"><table className="data-table">
                  <thead><tr><th>Registration</th><th>Present</th><th>Absent</th><th>Leave</th><th>Overall</th><th>Dates</th></tr></thead>
                  <tbody>{pageEntries.map(([registration, studentRows]) => {
                    const present = studentRows.filter((row) => row.status === "present").length;
                    const absent = studentRows.filter((row) => row.status === "absent").length;
                    const leave = studentRows.filter((row) => row.status === "excused").length;
                    const studentRate = rate(present, absent);
                    return <tr key={registration}>
                      <td className={studentRate !== null && studentRate < 0.75 ? "attendance-low-name" : undefined}>{registration}</td>
                      <td><span className="attendance-count-present">{present}</span></td>
                      <td><span className="attendance-count-absent">{absent}</span></td>
                      <td><span className="attendance-count-excused">{leave}</span></td>
                      <td><span className={studentRate !== null && studentRate < 0.75 ? "attendance-low-rate" : "attendance-rate-value"}>{percentage(studentRate)}</span>{studentRate !== null && studentRate < 0.75 && <small className="attendance-low-label">Below 75%</small>}</td>
                      <td><details><summary>View dates</summary><ul className="attendance-date-list">{studentRows.map((row) => <li key={row.session_date}>{displayDate(row.session_date)} <span className={`attendance-status attendance-status-${row.status}`}>{row.status === "present" ? "Present" : row.status === "absent" ? "Absent" : "Leave"}</span></li>)}</ul></details></td>
                    </tr>;
                  })}</tbody>
                </table></div> : <p className="empty-inline">No historical marks are recorded for this course and period.</p>}
                {pages > 1 && <nav className="attendance-pagination" aria-label="Student register pages">
                  {currentPage > 1 && <Link prefetch={false} href={pageHref(currentPage - 1)}>← Previous</Link>}
                  <span>Page {currentPage} of {pages} · {entries.length} students</span>
                  {currentPage < pages && <Link prefetch={false} href={pageHref(currentPage + 1)}>Next →</Link>}
                </nav>}
              </article>
            );
          })}
        </section>
      )}
    </section>
  );
}
