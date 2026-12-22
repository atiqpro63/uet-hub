type AttendancePoint = {
  code: string;
  title: string;
  month: string;
  present: number;
  absent: number;
  leave: number;
};

type Counts = { present: number; absent: number; leave: number };
const empty = (): Counts => ({ present: 0, absent: 0, leave: 0 });
const rate = (counts: Counts) => {
  const total = counts.present + counts.absent;
  return total ? counts.present / total * 100 : null;
};
const label = (value: number | null) => value === null ? "—" : value.toFixed(1) + "%";

export default function AttendanceInsights({ points, scope }: { points: AttendancePoint[]; scope: string }) {
  if (!points.length) return null;
  const total = empty();
  const months = new Map<string, Counts>();
  const courses = new Map<string, Counts & { title: string }>();
  for (const point of points) {
    const month = months.get(point.month) ?? empty();
    const course = courses.get(point.code) ?? { ...empty(), title: point.title };
    for (const key of ["present", "absent", "leave"] as const) {
      const count = Number(point[key]) || 0;
      total[key] += count;
      month[key] += count;
      course[key] += count;
    }
    months.set(point.month, month);
    courses.set(point.code, course);
  }
  const monthly = [...months.entries()].sort(([a], [b]) => a.localeCompare(b));
  const subjects = [...courses.entries()].sort(([a], [b]) => a.localeCompare(b));
  return <section className="insight-panel" aria-labelledby="attendance-insights-title">
    <div className="insight-heading"><div><span className="dashboard-section-kicker">ATTENDANCE INSIGHTS</span>
      <h2 id="attendance-insights-title">Attendance at a glance</h2></div><span className="insight-scope">{scope}</span></div>
    <div className="insight-stats">
      <div><span>Attendance rate</span><strong className={rate(total) !== null && rate(total)! < 75 ? "insight-low" : ""}>{label(rate(total))}</strong></div>
      <div><span>Present</span><strong className="insight-present">{total.present}</strong></div>
      <div><span>Absent</span><strong className="insight-absent">{total.absent}</strong></div>
      <div><span>Leave</span><strong className="insight-leave">{total.leave}</strong></div>
    </div>
    <div className="insight-charts">
      <div><h3>Monthly trend</h3><div className="insight-bars">
        {monthly.map(([month, counts]) => {
          const value = rate(counts);
          const name = /^\d{4}-\d{2}/.test(month) ? new Date(month.slice(0, 7) + "-15T12:00:00Z").toLocaleDateString("en-PK", { month: "short", year: "numeric", timeZone: "Asia/Karachi" }) : month;
          return <div className="insight-bar-row" key={month}><span>{name}</span>
            <div className="insight-track"><i className={value !== null && value < 75 ? "low" : ""} style={{ width: (value ?? 0) + "%" }} /></div>
            <strong>{label(value)}</strong></div>;
        })}
      </div></div>
      <div><h3>Subject comparison</h3><div className="insight-bars">
        {subjects.map(([code, counts]) => {
          const value = rate(counts);
          return <div className="insight-bar-row" key={code}><span title={counts.title}>{code}</span>
            <div className="insight-track"><i className={value !== null && value < 75 ? "low" : ""} style={{ width: (value ?? 0) + "%" }} /></div>
            <strong>{label(value)}</strong></div>;
        })}
      </div></div>
    </div>
    <p className="insight-note">Rate = present ÷ (present + absent). Leave is shown separately. Red bars indicate below 75%.</p>
  </section>;
}
