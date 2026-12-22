import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function ClassActivity() {
  const supabase = await createClient();
  const [courses, resources, updates] = await Promise.all([
    supabase.from("course_offerings").select("id", { count: "exact", head: true }),
    supabase.from("department_resources").select("id", { count: "exact", head: true }),
    supabase.from("department_announcements").select("id", { count: "exact", head: true }),
  ]);
  const metrics = [
    { label: "Course sections", count: courses.count, href: "/dashboard/courses" },
    { label: "Study resources", count: resources.count, href: "/dashboard/updates" },
    { label: "Class updates", count: updates.count, href: "/dashboard/updates" },
  ];
  return <section className="class-activity" aria-labelledby="class-activity-title">
    <div className="dashboard-section-heading"><div><span className="dashboard-section-kicker">CLASS ACTIVITY</span>
      <h2 id="class-activity-title">Class at a glance</h2></div><span className="dashboard-section-aside">Visible to your account</span></div>
    <div className="activity-metrics">{metrics.map(item => <Link href={item.href} prefetch={false} key={item.label}>
      <span>{item.label}</span><strong>{item.count === null ? "—" : item.count}</strong><small>Open →</small>
    </Link>)}</div>
  </section>;
}
