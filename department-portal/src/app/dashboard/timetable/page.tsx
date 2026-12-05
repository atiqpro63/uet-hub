import { createClient } from "@/lib/supabase/server";
import TimetableTabs from "./timetable-tabs";

export default async function TimetablePage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) return null;

  const { data: slots } = await supabase
    .from("class_timetable_slots")
    .select("id, day_of_week, starts_at, ends_at, course_name, course_code, room, instructor")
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
      <TimetableTabs slots={slots ?? []} />
    </section>
  );
}
