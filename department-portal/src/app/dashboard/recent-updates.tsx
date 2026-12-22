import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function RecentUpdates() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("department_announcements")
    .select("id, title, published_at").order("published_at", { ascending: false }).limit(3);
  return <section className="recent-updates" aria-labelledby="recent-updates-title">
    <div className="dashboard-section-heading"><div><span className="dashboard-section-kicker">CLASS BOARD</span><h2 id="recent-updates-title">Recent updates</h2></div>
      <Link href="/dashboard/updates" prefetch={false}>View all updates →</Link></div>
    {error ? <p className="empty-inline">Updates could not be loaded. Please refresh to try again.</p>
      : data?.length ? <ul>{data.map(item => <li key={item.id}><strong>{item.title}</strong>
        <time dateTime={item.published_at}>{new Date(item.published_at).toLocaleDateString("en-PK", { dateStyle: "medium", timeZone: "Asia/Karachi" })}</time>
      </li>)}</ul> : <p className="empty-inline">No class updates have been posted yet.</p>}
  </section>;
}
