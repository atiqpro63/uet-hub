import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAnnouncement } from "./actions";
import { StudyMaterialForm } from "./study-material-form";

type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export default async function UpdatesPage({ searchParams }: PageProps<"/dashboard/updates">) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) return null;

  const { data: profile } = await supabase.from("department_profiles")
    .select("role, account_status").eq("id", userId).maybeSingle();
  if (profile?.account_status !== "active") return null;
  const isStaff = ["admin", "faculty", "cr", "gr"].includes(profile.role);
  const [announcementResult, resourceResult, offeringResult] = await Promise.all([
    supabase.from("department_announcements")
      .select("id, title, body, published_at, offering:course_offerings(section_name, course:department_courses(course_code, title))")
      .order("published_at", { ascending: false }),
    supabase.from("department_resources")
      .select("id, title, resource_type, resource_url, created_at, offering:course_offerings(section_name, course:department_courses(course_code, title))")
      .order("created_at", { ascending: false }),
    supabase.from("course_offerings")
      .select("id, section_name, course:department_courses!inner(course_code, title)")
      .order("section_name"),
  ]);

  const resources = await Promise.all((resourceResult.data ?? []).map(async (item) => {
    if (/^https?:\/\//i.test(item.resource_url)) return { ...item, openUrl: item.resource_url };
    const { data } = await supabase.storage.from("class-study-materials")
      .createSignedUrl(item.resource_url, 30 * 60);
    return { ...item, openUrl: data?.signedUrl ?? null };
  }));

  return (
    <section className="dashboard-page">
      <div className="dashboard-header"><div><span className="eyebrow"><span className="eyebrow-dot" /> CLASS BOARD</span><h1>Updates & study material.</h1></div><p>Important class notices and files in one place</p></div>
      {params.posted === "announcement" && <p className="notice success-notice" role="status">Class update posted.</p>}
      {params.uploaded === "1" && <p className="notice success-notice" role="status">Study material uploaded for your class.</p>}
      {params.error === "role" && <p className="notice error-notice" role="alert">Your account is not assigned as class staff.</p>}
      {params.error === "announcement" && <p className="notice error-notice" role="alert">Enter an update title and message, then try again.</p>}

      {isStaff && offeringResult.data?.map((offering) => {
        const course = one(offering.course);
        return <article className="course-panel" key={`post-${offering.id}`}>
          <div className="course-panel-head"><div><span className="eyebrow">{course?.course_code} · {offering.section_name}</span><h2>Share with your class</h2><p>Post an important update or upload study material.</p></div></div>
          <div className="learning-create-grid">
            <form action={createAnnouncement} className="learning-form">
              <input type="hidden" name="course_offering_id" value={offering.id} />
              <h3>Post an important update</h3>
              <label>Title<input name="title" maxLength={160} required /></label>
              <label>Message<textarea name="body" rows={4} maxLength={4000} required /></label>
              <button className="button button-primary" type="submit">Post update →</button>
            </form>
            <StudyMaterialForm offeringId={offering.id} />
          </div>
        </article>;
      })}

      <div className="updates-columns">
        <section className="updates-column"><h2>Class updates</h2>
          {announcementResult.data?.length ? announcementResult.data.map((item) => {
            const offering = one(item.offering);
            const course = one(offering?.course);
            return <article className="update-card" key={item.id}><span className="eyebrow">{course ? `${course.course_code} · ${offering?.section_name}` : "CLASS NOTICE"}</span><h3>{item.title}</h3><p>{item.body}</p><small>{new Date(item.published_at).toLocaleDateString("en-PK", { dateStyle: "medium" })}</small></article>;
          }) : <div className="empty-inline">No current class updates.</div>}
        </section>
        <section className="updates-column"><h2>Study materials</h2>
          {resources.length ? resources.map((item) => {
            const offering = one(item.offering);
            const course = one(offering?.course);
            return <article className="resource-card" key={item.id}><div><span className="eyebrow">{item.resource_type}</span><h3>{item.title}</h3><p>{course ? `${course.course_code} · ${offering?.section_name}` : "Class resource"}</p></div>{item.openUrl ? <Link href={item.openUrl} target="_blank" rel="noreferrer">Open ↗</Link> : <span>Unavailable</span>}</article>;
          }) : <div className="empty-inline">No study materials have been posted yet.</div>}
        </section>
      </div>
    </section>
  );
}
