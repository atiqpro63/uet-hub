"use client";

import { useState } from "react";

export type CalendarMark = {
  id: string; date: string; code: string; title: string; status: string;
};

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function shiftMonth(month: string, amount: number) {
  const [year, number] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, number - 1 + amount, 1));
  return date.toISOString().slice(0, 7);
}

export default function AttendanceCalendar({ rows, initialMonth }: { rows: CalendarMark[]; initialMonth: string }) {
  const subjects = Array.from(new Map(rows.map((row) => [row.code, row.title])).entries()).sort(([a], [b]) => a.localeCompare(b));
  const [subject, setSubject] = useState(subjects[0]?.[0] ?? "");
  const [month, setMonth] = useState(initialMonth);
  const subjectRows = rows.filter((row) => row.code === subject);
  const monthRows = subjectRows.filter((row) => row.date.startsWith(month));
  const present = subjectRows.filter((row) => row.status === "present" || row.status === "late").length;
  const absent = subjectRows.filter((row) => row.status === "absent").length;
  const total = present + absent;
  const percentage = total ? (100 * present / total).toFixed(1) : null;
  const needed = Math.max(0, 3 * absent - present);
  const [year, monthNumber] = month.split("-").map(Number);
  const first = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((first + length) / 7) * 7 }, (_, index) => {
    const day = index - first + 1;
    return day > 0 && day <= length ? day : null;
  });

  return (
    <section className="calendar-feature" aria-label="Attendance calendar and calculator">
      <div className="dashboard-section-heading"><div><span className="dashboard-section-kicker">YOUR ATTENDANCE TOOLS</span><h2>Calendar & calculator</h2></div></div>
      {subjects.length ? <>
        <div className="calendar-controls">
          <label>Subject<select value={subject} onChange={(event) => setSubject(event.target.value)}>
            {subjects.map(([code, title]) => <option value={code} key={code}>{code} · {title}</option>)}
          </select></label>
          <label>Month<input type="month" value={month} onChange={(event) => { if (event.target.value) setMonth(event.target.value); }} /></label>
          <div className="calendar-step"><button type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">←</button><button type="button" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">→</button></div>
        </div>
        <div className="calculator-result">
          <div><span className="dashboard-section-kicker">OVERALL FOR THIS SUBJECT</span><strong>{percentage === null ? "No marks" : percentage + "%"}</strong></div>
          <p>{total === 0 ? "A percentage will appear after present or absent marks are recorded." : needed ? `Attend the next ${needed} ${needed === 1 ? "class" : "classes"} to reach 75%, assuming no further absences.` : "You are at or above 75%."}
            <small>Leave and unmarked classes are excluded from this calculation.</small>
          </p>
        </div>
        <div className="calendar-legend"><span className="attendance-status attendance-status-present">Present</span><span className="attendance-status attendance-status-absent">Absent</span><span className="attendance-status attendance-status-excused">Leave</span></div>
        <div className="attendance-calendar">
          {days.map((day) => <div className="calendar-day-heading" key={day}>{day}</div>)}
          {cells.map((day, index) => {
            const date = day === null ? "" : `${month}-${String(day).padStart(2, "0")}`;
            const marks = monthRows.filter((row) => row.date === date);
            return <div className={day === null ? "calendar-cell calendar-blank" : "calendar-cell"} key={index}>
              {day !== null && <><span>{day}</span>{marks.map((mark) => <small key={mark.id} className={`attendance-status attendance-status-${mark.status === "late" ? "present" : mark.status}`}>
                {mark.status === "excused" ? "Leave" : mark.status === "late" ? "Late" : mark.status === "present" ? "Present" : "Absent"}
              </small>)}</>}
            </div>;
          })}
        </div>
      </> : <p className="empty-inline">Your calendar will appear when attendance marks are available.</p>}
    </section>
  );
}
