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
  const isStaff = ["faculty", "cr", "gr", "admin", "owner"].includes(profile.role);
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
        .select("id, status, marked_at, session:class_sessions!inner(id, session_date, ends_at, offering:course_offerings!inner(section_name, course:department_courses!inner(course_code, title)))")
        .eq("student_id", userId).order("marked_at", { ascending: false }),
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

    return (
      <section className="dashboard-page">
        <div className="dashboard-header">
          <div><span className="eyebrow"><span className="eyebrow-dot" /> ATTENDANCE LEDGER</span><h1>Your attendance.</h1></div>
          <p>Records entered by your assigned course staff</p>
        </div>
        {params.pin_saved === "1" && <p className="notice success-notice" role="status">Your attendance is recorded for this class.</p>}
        {flash && <p className="notice error-notice" role="alert">{flash}</p>}
        <div className="attendance-summary" aria-label="Your attendance summary">
          <article><span>ATTENDED</span><strong>{attended} / {completedCount}</strong><small>Present or late</small></article>
          <article><span>ABSENT</span><strong>{summary.absent ?? 0}</strong><small>Marked absent</small></article>
          <article><span>EXCUSED</span><strong>{summary.excused ?? 0}</strong><small>Excused classes</small></article>
          <article><span>NOT RECORDED</span><strong>{unmarked}</strong><small>Staff has not saved a mark</small></article>
        </div>
        {liveSessionsResult.data?.length ? <section className="live-session-area"><h2>Open attendance sessions</h2><div className="live-session-grid">{liveSessionsResult.data.map((session) => {
          const offering = one(session.offering);
          const course = one(offering?.course);
          return <article className="live-session-card" key={session.id}><span className="eyebrow">{course?.course_code} · SECTION {offering?.section_name}</span><h3>{course?.title}</h3><p>Started {new Date(session.starts_at).toLocaleTimeString("en-PK", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit" })} · Closes {session.ends_at ? new Date(session.ends_at).toLocaleTimeString("en-PK", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit" }) : "soon"}</p><form action={submitAttendancePin} className="pin-submit-form"><input type="hidden" name="session_id" value={session.id} /><label htmlFor={`pin-${session.id}`}>Four-digit class code</label><input id={`pin-${session.id}`} name="passcode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4}" maxLength={4} placeholder="0000" required /><button className="button button-primary" type="submit">Mark me present <span aria-hidden="true">→</span></button></form></article>;
        })}</div></section> : <p className="empty-inline live-session-empty">No live attendance session is open for your course sections right now.</p>}
        {records?.length ? (
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>Course</th><th>Section</th><th>Class date</th><th>Status</th></tr></thead>
            <tbody>{records.map((record) => {
              const session = one(record.session);
              const offering = one(session?.offering);
              const course = one(offering?.course);
              return <tr key={record.id}><td>{course?.course_code} · {course?.title}</td><td>{offering?.section_name}</td><td>{session?.session_date}</td><td><span className={`status-pill status-${record.status}`}>{record.status}</span></td></tr>;
            })}</tbody>
          </table></div>
        ) : <div className="empty-state"><span className="empty-icon">◷</span><h2>No attendance records yet</h2><p>Your course staff will add class records after the roster is set up.</p></div>}
      </section>
    );
  }

  const { data: offerings } = await supabase
    .from("course_offerings")
      .select("id, section_name, course:department_courses!inner(course_code, title)")
    .order("section_name");

  const courseSections = await Promise.all((offerings ?? []).map(async (offering) => {
    const [rosterResult, sessionsResult] = await Promise.all([
      supabase.from("course_enrollments")
        .select("student_id, student:department_profiles!course_enrollments_student_id_fkey(registration_no, full_name)")
        .eq("course_offering_id", offering.id),
      supabase.from("class_sessions")
        .select("id, session_date, starts_at, ends_at")
        .eq("course_offering_id", offering.id)
        .order("session_date", { ascending: false }),
    ]);
    const sessions = await Promise.all((sessionsResult.data ?? []).map(async (session) => {
      const { data: marks } = await supabase.from("class_attendance")
        .select("student_id, status")
        .eq("session_id", session.id);
      const { data: pin } = session.ends_at && new Date(session.ends_at).getTime() > Date.now()
        ? await supabase.rpc("get_live_attendance_pin", { target_session: session.id })
        : { data: null };
      return { ...session, marks: marks ?? [], livePin: Array.isArray(pin) ? pin[0] : null };
    }));
    const completedSessions = sessions.filter((session) => session.ends_at && new Date(session.ends_at).getTime() <= Date.now());
    const summary = (rosterResult.data ?? []).map((entry) => {
      const student = one(entry.student);
      const counts = { present: 0, late: 0, absent: 0, excused: 0 };
      for (const session of completedSessions) {
        const status = session.marks.find((mark) => mark.student_id === entry.student_id)?.status;
        if (status && status in counts) counts[status as keyof typeof counts] += 1;
      }
      return { id: entry.student_id, name: student?.full_name ?? "Student", registration: student?.registration_no ?? "—", ...counts, unmarked: completedSessions.length - counts.present - counts.late - counts.absent - counts.excused };
    });
    return { ...offering, roster: rosterResult.data ?? [], sessions, summary, completedCount: completedSessions.length };
  }));

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div><span className="eyebrow"><span className="eyebrow-dot" /> COURSE STAFF</span><h1>Take attendance.</h1></div>
        <p>Open a short class code or record the roll. CR/GR can review the full class summary.</p>
      </div>
      {typeof params.created === "string" && <p className="notice success-notice" role="status">Live session opened. Share the displayed code with students in class.</p>}
      {params.saved === "1" && <p className="notice success-notice" role="status">Attendance saved for this session.</p>}
      {params.pin_saved === "1" && <p className="notice success-notice" role="status">Attendance recorded from the live class code.</p>}
      {flash && <p className="notice error-notice" role="alert">{flash}</p>}
      {liveSessionsResult.data?.length ? <section className="live-session-area"><h2>Open attendance sessions for your class</h2><div className="live-session-grid">{liveSessionsResult.data.map((session) => {
        const offering = one(session.offering);
        const course = one(offering?.course);
        return <article className="live-session-card" key={session.id}><span className="eyebrow">{course?.course_code} · SECTION {offering?.section_name}</span><h3>{course?.title}</h3><p>Closes {session.ends_at ? new Date(session.ends_at).toLocaleTimeString("en-PK", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit" }) : "soon"}</p><form action={submitAttendancePin} className="pin-submit-form"><input type="hidden" name="session_id" value={session.id} /><label htmlFor={`pin-${session.id}`}>Four-digit class code</label><input id={`pin-${session.id}`} name="passcode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4}" maxLength={4} placeholder="0000" required /><button className="button button-primary" type="submit">Mark me present <span aria-hidden="true">→</span></button></form></article>;
      })}</div></section> : null}

      {courseSections.length ? courseSections.map((offering) => {
        const course = one(offering.course);
        return (
          <article className="course-panel" key={offering.id}>
            <div className="course-panel-head">
              <div><span className="eyebrow">{course?.course_code} · SECTION {offering.section_name}</span><h2>{course?.title}</h2><p>{offering.roster.length} approved students on the roster</p></div>
              <form action={createClassSession}>
                <input type="hidden" name="course_offering_id" value={offering.id} />
                <label className="session-duration-label">PIN valid<select name="duration_minutes" defaultValue="5"><option value="3">3 minutes</option><option value="5">5 minutes</option><option value="10">10 minutes</option><option value="15">15 minutes</option></select></label>
                <button className="button button-primary" type="submit">Open PIN session <span aria-hidden="true">+</span></button>
              </form>
            </div>

            <section className="class-attendance-summary">
              <h3>Whole-class attendance summary <small>{offering.completedCount} completed class sessions</small></h3>
              {offering.summary.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Student</th><th>Registration</th><th>Present / late</th><th>Absent</th><th>Excused</th><th>Not recorded</th></tr></thead><tbody>{offering.summary.map((row) => <tr key={row.id}><td>{row.name}</td><td>{row.registration}</td><td>{row.present + row.late} / {offering.completedCount}</td><td>{row.absent}</td><td>{row.excused}</td><td>{row.unmarked}</td></tr>)}</tbody></table></div> : <p className="empty-inline">The class roster has not been set up yet.</p>}
            </section>

            {offering.sessions.length ? offering.sessions.map((session) => {
              const existingMarks = new Map(session.marks.map((mark) => [mark.student_id, mark.status]));
              return (
                <form action={saveSessionAttendance} className="session-form" key={session.id}>
                  <div className="session-heading"><div><span className="eyebrow">CLASS SESSION</span><h3>{session.session_date}</h3></div><span className="session-count">{session.marks.length} marked</span></div>
                  {session.livePin && <div className="live-pin-display"><span>SHARE THIS CLASS CODE</span><strong>{session.livePin.passcode}</strong><small>Valid until {new Date(session.livePin.expires_at).toLocaleTimeString("en-PK", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit" })}</small></div>}
                  <input type="hidden" name="session_id" value={session.id} />
                  {offering.roster.length ? (
                    <div className="roster-list">
                      {offering.roster.map((entry) => {
                        const student = one(entry.student);
                        return <label className="roster-row" key={entry.student_id}>
                          <span><strong>{student?.full_name ?? "Student"}</strong><small>{student?.registration_no ?? "Registration pending"}</small></span>
                          <select name={`status:${entry.student_id}`} defaultValue={existingMarks.get(entry.student_id) ?? ""} required aria-label={`Attendance status for ${student?.full_name ?? "student"}`}>
                            <option value="" disabled>Choose status</option><option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option><option value="excused">Excused</option>
                          </select>
                        </label>;
                      })}
                    </div>
                  ) : <p className="empty-inline">The administrator has not loaded the student roster for this section.</p>}
                  {offering.roster.length > 0 && <button className="button button-primary save-attendance" type="submit">Save attendance <span aria-hidden="true">→</span></button>}
                </form>
              );
            }) : <div className="empty-inline session-empty">No class session has been opened for this section today.</div>}
          </article>
        );
      }) : <div className="empty-state"><span className="empty-icon">▦</span><h2>No assigned course sections</h2><p>When an administrator assigns your course sections and roster, attendance actions will appear here.</p></div>}
    </section>
  );
}
