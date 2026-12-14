import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAnnouncement } from "./actions";
import { StudyMaterialForm } from "./study-material-form";

type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

const resourceCategories = [
  { key: "DM", title: "Discrete Mathematics", courseCode: "CSC-101" },
  { key: "AICT", title: "Applications of ICT", courseCode: "CSC-100" },
  { key: "PF", title: "Programming Fundamentals", courseCode: "CSC-102" },
  { key: "PF-L", title: "Programming Fundamentals Lab", courseCode: "CSC-102L" },
  { key: "AICT-L", title: "Applications of ICT Lab", courseCode: "CSC-100L" },
  { key: "CAL", title: "Calculus", courseCode: "MA-123" },
  { key: "PHY", title: "Applied Physics", courseCode: "PHY-111" },
  { key: "OTHER", title: "Other class resources", courseCode: "" },
] as const;

type ResourceCategoryKey = (typeof resourceCategories)[number]["key"];

function categoryForResource(courseCode: string | null | undefined, title: string): ResourceCategoryKey {
  const code = (courseCode ?? "").toUpperCase().replaceAll("-", "");
  const text = title.toLowerCase();
  if (code === "CSC100L") return "AICT-L";
  if (code === "CSC100") return "AICT";
  if (code === "CSC102L") return "PF-L";
  if (code === "CSC102") return "PF";
  if (code === "CSC101" || code === "CMPE251") return "DM";
  if (code === "MA123") return "CAL";
  if (code.startsWith("PHY")) return "PHY";
  if (text.includes("applications of information") && text.includes("lab")) return "AICT-L";
  if (text.includes("applications of information") || text.includes("aict")) return "AICT";
  if (text.includes("programming fundamentals") && text.includes("lab")) return "PF-L";
  if (text.includes("programming fundamentals") || text.includes("python project")) return "PF";
  if (text.includes("discrete")) return "DM";
  if (text.includes("calculus")) return "CAL";
  if (text.includes("applied physics") || text.includes("physics")) return "PHY";
  return "OTHER";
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
    const offering = one(item.offering);
    const course = one(offering?.course);
    const openUrl = /^https?:\/\//i.test(item.resource_url)
      ? item.resource_url
      : (await supabase.storage.from("class-study-materials").createSignedUrl(item.resource_url, 30 * 60)).data?.signedUrl ?? null;
    return {
      ...item,
      openUrl,
      category: categoryForResource(course?.course_code, item.title),
      courseLabel: course?.title ?? "Class resource",
      courseCode: course?.course_code ?? null,
    };
  }));

  const groupedResources = resourceCategories.map((category) => ({
    category,
    items: resources.filter((item) => item.category === category.key),
  }));

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div><span className="eyebrow"><span className="eyebrow-dot" /> CLASS BOARD</span><h1>Resources & updates.</h1></div>
        <p>Subject-wise files, lecture material, and important class announcements</p>
      </div>
      {params.posted === "announcement" && <p className="notice success-notice" role="status">Class update posted.</p>}
      {params.uploaded === "1" && <p className="notice success-notice" role="status">Study material uploaded for your class.</p>}
      {params.error === "role" && <p className="notice error-notice" role="alert">Your account is not assigned as class staff.</p>}
      {params.error === "announcement" && <p className="notice error-notice" role="alert">Enter an update title and message, then try again.</p>}

      {isStaff && offeringResult.data?.map((offering) => {
        const course = one(offering.course);
        const categoryKey = categoryForResource(course?.course_code, course?.title ?? "");
        const category = resourceCategories.find((item) => item.key === categoryKey) ?? resourceCategories.at(-1)!;
        return (
          <article className="course-panel" key={`post-${offering.id}`}>
            <div className="course-panel-head">
              <div><span className="eyebrow">{category.key.replace("-L", " (L)")} · {course?.course_code} · DS-26 (Fall)</span><h2>Share with {category.title}</h2><p>Uploads from this form appear automatically in the matching resource category.</p></div>
            </div>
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
          </article>
        );
      })}

      <div className="updates-columns">
        <section className="updates-column"><h2>Class updates</h2>
          {announcementResult.data?.length ? announcementResult.data.map((item) => {
            const offering = one(item.offering);
            const course = one(offering?.course);
            const category = resourceCategories.find((entry) => entry.key === categoryForResource(course?.course_code, course?.title ?? ""));
            return <article className="update-card" key={item.id}><span className="eyebrow">{category ? `${category.key.replace("-L", " (L)")} · ${course?.course_code}` : "CLASS NOTICE"}</span><h3>{item.title}</h3><p>{item.body}</p><small>{new Date(item.published_at).toLocaleDateString("en-PK", { dateStyle: "medium" })}</small></article>;
          }) : <div className="empty-inline">No current class updates.</div>}
        </section>
        <section className="updates-column study-materials-column">
          <h2>Study materials</h2>
          <p className="resource-intro">Open a subject to find its lecture notes, slides, manuals, and other class files.</p>
          <div className="resource-category-grid">
            {groupedResources.map(({ category, items }) => (
              <section className="resource-category" key={category.key} aria-labelledby={`resource-${category.key}`}>
                <div className="resource-category-heading">
                  <div><span className="eyebrow">{category.key.replace("-L", " (L)")}{category.courseCode ? ` · ${category.courseCode}` : ""}</span><h3 id={`resource-${category.key}`}>{category.title}</h3></div>
                  <span className="resource-count">{items.length}</span>
                </div>
                {items.length ? items.map((item) => (
                  <article className="resource-card" key={item.id}>
                    <div><span className="eyebrow">{item.resource_type}</span><h4>{item.title}</h4><p>{item.courseLabel}{item.courseCode ? ` · ${item.courseCode}` : ""}</p></div>
                    {item.openUrl ? <Link href={item.openUrl} target="_blank" rel="noreferrer">Open ↗</Link> : <span>Unavailable</span>}
                  </article>
                )) : <p className="resource-empty">No resources posted in this category yet.</p>}
              </section>
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}
