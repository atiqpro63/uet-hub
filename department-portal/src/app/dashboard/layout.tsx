import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import DashboardNavigation from "./dashboard-navigation";

export const instant = false;

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("department_profiles")
    .select("full_name, role, account_status, registration_no, class_section")
    .eq("id", userId)
    .maybeSingle();

  const dsMember =
    ["admin", "owner", "faculty"].includes(profile?.role ?? "") ||
    /^20\d{2}-DS-\d{3}$/.test(profile?.registration_no ?? "");
  const hasDsAccess = profile?.account_status === "active" && dsMember;
  const navigation = [
    ["Overview", "/dashboard"],
    ["Attendance", "/dashboard/attendance"],
    ["Timetable", "/dashboard/timetable"],
    ["Courses", "/dashboard/courses"],
    ...(profile?.role === "student" || profile?.role === "cr" || profile?.role === "gr" ? [["Choose subjects", "/dashboard/enroll"]] : []),
    ["Updates", "/dashboard/updates"],
    ["Classwork", "/dashboard/learning"],
    ...(["admin", "owner"].includes(profile?.role ?? "") ? [["DS class admin", "/dashboard/admin"], ["People & access", "/dashboard/admin/people"]] : []),
  ];

  return (
    <main className="site-shell">
      <header className="topbar">
        <Link className="brand" href="/dashboard" aria-label="UET Hub dashboard">
          <span className="brand-mark"><img src="/brand-mark.svg" alt="" /></span>
          <span className="brand-name">UET<span>HUB</span></span>
        </Link>
        {hasDsAccess ? (
          <DashboardNavigation items={navigation.map(([label, href]) => ({ label, href }))} />
        ) : <span className="access-note">DS CLASS PILOT</span>}
        <form action="/auth/sign-out" method="post" className="signout-form">
          <button type="submit">Sign out ↗</button>
        </form>
      </header>

      {hasDsAccess ? (
        <div className="portal-identity">
          <span>{profile?.full_name}</span>
          <span className="identity-role">{profile.role}</span>
          <span className="identity-role">{profile?.class_section ?? "DS-26 (Fall)"}</span>
        </div>
      ) : profile?.account_status === "active" ? (
        <section className="dashboard-page">
          <div className="pending-card">
            <span className="eyebrow"><span className="eyebrow-dot" /> DS CLASS PILOT</span>
            <h1>This portal is currently for the Data Science class.</h1>
            <p>Access is limited to the DS first-semester class and its assigned teaching staff. Other classes can be added in a later term.</p>
          </div>
        </section>
      ) : (
        <section className="dashboard-page">
          <div className="pending-card">
            <span className="eyebrow"><span className="eyebrow-dot" /> ACCESS REVIEW</span>
            <h1>Your account is awaiting approval.</h1>
            <p>A department administrator must verify your identity and course roster before portal information is available.</p>
            <p>If you think this is a mistake, contact the department administrator.</p>
          </div>
        </section>
      )}

      {hasDsAccess ? children : null}
      <footer className="footer">
        <Link className="brand" href="/dashboard"><span className="brand-mark"><img src="/brand-mark.svg" alt="" /></span><span className="brand-name">UET<span>HUB</span></span></Link>
        <span>Data Science class · First-semester pilot</span>
        <span className="identity-role">Private class access</span>
      </footer>
    </main>
  );
}
