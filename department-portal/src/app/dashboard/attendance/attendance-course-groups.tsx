"use client";

import { useState } from "react";
import { createClassSession, saveSessionAttendance } from "./actions";

type Student = { full_name: string | null; registration_no: string | null };
type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

type RosterEntry = { student_id: string; student: Relation<Student> };
type Mark = { student_id: string; status: string };
type LivePin = { passcode: string; expires_at: string } | null;
type Session = {
  id: string;
  session_date: string;
  starts_at: string;
  ends_at: string | null;
  marks: Mark[];
  livePin: LivePin;
};
type SummaryRow = {
  id: string;
  name: string;
  registration: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  unmarked: number;
};
type Offering = {
  id: string;
  course_id: string;
  program_code: string | null;
  section_name: string;
  course: Relation<{ course_code: string; title: string }>;
  roster: RosterEntry[];
  sessions: Session[];
  summary: SummaryRow[];
  completedCount: number;
};

export default function AttendanceCourseGroups({ offerings }: { offerings: Offering[] }) {
  const [selectedByCourse, setSelectedByCourse] = useState<Record<string, string>>({});
  const [selectedSessions, setSelectedSessions] = useState<Record<string, string>>({});
  const grouped = new Map<string, { course: Offering["course"]; offerings: Offering[] }>();

  for (const offering of offerings) {
    const group = grouped.get(offering.course_id) ?? { course: offering.course, offerings: [] };
    group.offerings.push(offering);
    grouped.set(offering.course_id, group);
  }

  if (grouped.size === 0) {
    return <div className="empty-state"><span className="empty-icon">▦</span><h2>No assigned course sections</h2><p>When an administrator assigns your course sections and roster, attendance actions will appear here.</p></div>;
  }

  return (
    <div className="attendance-course-groups">\n      <div className="attendance-export-toolbar"><a className="button button-secondary" href="/dashboard/attendance/export">Download semester Excel</a><span>One worksheet per course section</span></div>
      {Array.from(grouped.entries()).map(([courseId, group]) => {
        const course = one(group.course);
        const selectedId = selectedByCourse[courseId] ?? group.offerings[0]?.id;
        const offering = group.offerings.find((item) => item.id === selectedId) ?? group.offerings[0];
        if (!offering) return null;
        const selectedSession = offering.sessions.find((session) => session.id === selectedSessions[offering.id]) ?? offering.sessions[0];

        return (
          <article className="course-panel" key={courseId}>
            <div className="course-panel-head">
              <div>
                <span className="eyebrow">{course?.course_code}</span>
                <h2>{course?.title}</h2>
                <p>{offering.roster.length} approved students · {offering.program_code ?? "Program"} section</p>
              </div>
              <div className="attendance-course-controls">
                <label className="session-duration-label">
                  Program / section
                  <select
                    value={offering.id}
                    onChange={(event) => setSelectedByCourse((current) => ({ ...current, [courseId]: event.target.value }))}
                    aria-label={`Select program section for ${course?.title ?? "course"}`}
                  >
                    {group.offerings.map((option) => (
                      <option value={option.id} key={option.id}>
                        {option.program_code ?? "Section"} · Section {option.section_name}
                      </option>
                    ))}
                  </select>
                </label>
                <form action={createClassSession}>
                  <input type="hidden" name="course_offering_id" value={offering.id} />
                  <label className="session-duration-label">
                    PIN valid
                    <select name="duration_minutes" defaultValue="5">
                      <option value="3">3 minutes</option>
                      <option value="5">5 minutes</option>
                      <option value="10">10 minutes</option>
                      <option value="15">15 minutes</option>
                    </select>
                  </label>
                  <button className="button button-primary" type="submit">Open PIN session <span aria-hidden="true">+</span></button>
                </form>
              </div>
            </div>

            <section className="class-attendance-summary">
              <h3>Whole-class attendance summary <small>{offering.completedCount} completed class sessions</small></h3>
              {offering.summary.length ? (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Student</th><th>Registration</th><th>Present / late</th><th>Absent</th><th>Excused</th><th>Not recorded</th></tr></thead>
                    <tbody>{offering.summary.map((row) => (
                      <tr key={row.id}>
                        <td>{row.name}</td><td>{row.registration}</td>
                        <td><span className="attendance-count-present">{row.present + row.late}</span> / {offering.completedCount}</td>
                        <td><span className="attendance-count-absent">{row.absent}</span></td><td><span className="attendance-count-excused">{row.excused}</span></td><td>{row.unmarked}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : <p className="empty-inline">The class roster has not been set up yet.</p>}
            </section>

            {offering.sessions.length > 0 && <label className="attendance-session-picker">
              Class session
              <select value={selectedSession?.id ?? ""} onChange={(event) => setSelectedSessions((current) => ({ ...current, [offering.id]: event.target.value }))}>
                {offering.sessions.map((session) => <option key={session.id} value={session.id}>{session.session_date} · {session.starts_at.slice(0, 5)} · {session.marks.length} marked</option>)}
              </select>
            </label>}
            {selectedSession ? [selectedSession].map((session) => {
              const existingMarks = new Map(session.marks.map((mark) => [mark.student_id, mark.status]));
              return (
                <form action={saveSessionAttendance} className="session-form" key={session.id}>
                  <div className="session-heading">
                    <div><span className="eyebrow">CLASS SESSION · {offering.program_code}</span><h3>{session.session_date}</h3></div>
                    <span className="session-count">{session.marks.length} marked</span>
                  </div>
                  {session.livePin && (
                    <div className="live-pin-display">
                      <span>SHARE THIS {offering.program_code} CLASS CODE</span>
                      <strong>{session.livePin.passcode}</strong>
                      <small>Valid until {new Date(session.livePin.expires_at).toLocaleTimeString("en-PK", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit" })}</small>
                    </div>
                  )}
                  <input type="hidden" name="session_id" value={session.id} />
                  {offering.roster.length ? (
                    <div className="roster-list">
                      {offering.roster.map((entry) => {
                        const student = one(entry.student);
                        return (
                          <label className="roster-row" key={entry.student_id}>
                            <span><strong>{student?.full_name ?? "Student"}</strong><small>{student?.registration_no ?? "Registration pending"}</small></span>
                            <select name={`status:${entry.student_id}`} defaultValue={existingMarks.get(entry.student_id) ?? ""} required aria-label={`Attendance status for ${student?.full_name ?? "student"}`}>
                              <option value="" disabled>Choose status</option>
                              <option value="present">Present</option>
                              <option value="absent">Absent</option>
                              <option value="late">Late</option>
                              <option value="excused">Excused</option>
                            </select>
                          </label>
                        );
                      })}
                    </div>
                  ) : <p className="empty-inline">The administrator has not loaded the student roster for this section.</p>}
                  {offering.roster.length > 0 && <button className="button button-primary save-attendance" type="submit">Save attendance <span aria-hidden="true">→</span></button>}
                </form>
              );
            }) : <div className="empty-inline session-empty">No class session has been opened for this program section yet.</div>}
          </article>
        );
      })}
    </div>
  );
}
