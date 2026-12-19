export default function AttendanceLoading() {
  return (
    <section className="dashboard-page" aria-busy="true" aria-live="polite">
      <div className="dashboard-header">
        <div><span className="eyebrow"><span className="eyebrow-dot" /> ATTENDANCE LEDGER</span><h1>Attendance.</h1></div>
        <p>Loading attendance records…</p>
      </div>
    </section>
  );
}
