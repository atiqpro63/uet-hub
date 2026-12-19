import Link from "next/link";

type Slot = { id: string; starts_at: string; ends_at: string; course_name: string; course_code: string; room: string | null; instructor: string };
type Deadline = { title: string; code: string; kind: string; due: string };

function dueDate(value: string) {
  return new Date(value).toLocaleString("en-PK", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi",
  });
}

export default function DailyBrief({ weekday, slots, deadlines }: {
  weekday: string; slots: Slot[]; deadlines: Deadline[];
}) {
  return (
    <section className="daily-brief" aria-label="Daily class information">
      <article className="brief-card">
        <div className="brief-heading">
          <div><span className="dashboard-section-kicker">DAILY SCHEDULE</span><h2>Today’s classes</h2></div>
          <span className="brief-day">{weekday}</span>
        </div>
        {slots.length ? <ul className="brief-list">{slots.map((slot) => (
          <li key={slot.id}>
            <span className="brief-time">{slot.starts_at.slice(0, 5)}</span>
            <div><strong>{slot.course_name}</strong><small>{slot.course_code} · {slot.room || "Room to be confirmed"} · {slot.instructor}</small></div>
          </li>
        ))}</ul> : <p className="brief-empty">No classes are scheduled for today.</p>}
        <Link className="brief-link" href="/dashboard/timetable">Full timetable →</Link>
      </article>
      <article className="brief-card">
        <div className="brief-heading">
          <div><span className="dashboard-section-kicker">YOUR CLASSWORK</span><h2>Upcoming deadlines</h2></div>
        </div>
        {deadlines.length ? <ul className="brief-list">{deadlines.map((task, index) => (
          <li key={task.code + task.kind + task.title + index}>
            <span className="brief-kind">{task.kind}</span>
            <div><strong>{task.title}</strong><small>{task.code} · Due {dueDate(task.due)}</small></div>
          </li>
        ))}</ul> : <p className="brief-empty">No upcoming unsubmitted deadlines for your enrolled sections.</p>}
        <Link className="brief-link" href="/dashboard/learning">Open classwork →</Link>
      </article>
    </section>
  );
}
