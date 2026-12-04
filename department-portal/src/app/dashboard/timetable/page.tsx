import { createClient } from "@/lib/supabase/server";

const dayNames: Record<number, string> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
};

export default async function TimetablePage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) return null;

  const { data: slots } = await supabase
    .from("class_timetable_slots")
    .select("id, day_of_week, starts_at, ends_at, course_name, room, instructor")
    .order("day_of_week")
    .order("starts_at");

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div>
          <span className="eyebrow"><span className="eyebrow-dot" /> CLASS SCHEDULE</span>
          <h1>Your timetable.</h1>
        </div>
        <p>The weekly timetable shared by your class</p>
      </div>
      <p className="notice success-notice">Thursday is the official reserved day / off.</p>
      {slots?.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Day</th><th>Time</th><th>Course</th><th>Room</th><th>Instructor</th></tr>
            </thead>
            <tbody>
              {slots.map((slot) => (
                <tr key={slot.id}>
                  <td>{dayNames[slot.day_of_week] ?? "Day"}</td>
                  <td>{slot.starts_at.slice(0, 5)} – {slot.ends_at.slice(0, 5)}</td>
                  <td>{slot.course_name}</td>
                  <td>{slot.room}</td>
                  <td>{slot.instructor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state">
          <span className="empty-icon">▦</span>
          <h2>No timetable published</h2>
          <p>Your class schedule will appear here when it is available.</p>
        </div>
      )}
    </section>
  );
}
