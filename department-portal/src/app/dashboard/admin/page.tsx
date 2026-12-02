import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { approveDepartmentMember, assignFaculty, createClassOffering } from "./actions";

type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function errorMessage(error: string | undefined) {
  if (error === "course") return "Enter a valid course, term, and section.";
  if (error === "term") return "The academic term could not be saved.";
  if (error === "offering") return "The course section could not be created.";
  if (error === "approval") return "The account could not be approved. Refresh and try again.";
  if (error === "roster") return "This student does not match the saved roster and student UET email.";
  if (error === "enrollment") return "The student could not be added to this course section.";
  if (error === "representative") return "That course already has a different CR or GR assigned.";
  if (error === "staff-email") return "Verify the staff member's exact name and official @uet.edu.pk address.";
  if (error === "faculty") return "The faculty assignment could not be saved. Check the selected account and section.";
  return null;
}

export default async function AdminPage({ searchParams }: PageProps<"/dashboard/admin">) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) redirect("/login");
  const { data: profile } = await supabase.from("department_profiles")
    .select("role, account_status").eq("id", userId).maybeSingle();
  if (profile?.role !== "admin" || profile.account_status !== "active") redirect("/dashboard");

  const [pendingResult, rosterResult, offeringsResult, facultyResult] = await Promise.all([
    supabase.from("department_profiles")
      .select("id, email, registration_no, full_name, created_at")
      .eq("account_status", "pending").order("created_at", { ascending: true }),
    supabase.from("department_roster").select("registration_no, legacy_role"),
    supabase.from("course_offerings")
      .select("id, section_name, faculty_id, course:department_courses!inner(course_code, title), term:academic_terms!inner(name)")
      .order("section_name"),
    supabase.from("department_profiles").select("id, full_name, email")
      .eq("role", "faculty").eq("account_status", "active").order("full_name"),
  ]);
  const legacyRoleByRegistration = new Map((rosterResult.data ?? []).map((entry) => [entry.registration_no, entry.legacy_role]));
  const flash = errorMessage(typeof params.error === "string" ? params.error : undefined);

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div><span className="eyebrow"><span className="eyebrow-dot" /> DEPARTMENT ADMIN</span><h1>Manage department access.</h1></div>
        <p>Set up course sections, verify account requests, assign faculty, and appoint each section’s CR/GR. University LMS registration remains the official course record.</p>
      </div>
      {params.created === "1" && <p className="notice success-notice" role="status">Course section saved.</p>}
      {params.approved === "student" && <p className="notice success-notice" role="status">Student or representative approved and enrolled in the section.</p>}
      {params.approved === "faculty" && <p className="notice success-notice" role="status">Faculty account approved. Assign them to a course section below.</p>}
      {params.faculty === "1" && <p className="notice success-notice" role="status">Faculty assignment saved.</p>}
      {flash && <p className="notice error-notice" role="alert">{flash}</p>}

      <article className="course-panel">
        <div className="course-panel-head"><div><span className="eyebrow">COURSE SETUP</span><h2>Create a term and course section</h2><p>Add the department’s active academic sections here, then publish timetable slots from the timetable page.</p></div></div>
        <form action={createClassOffering} className="admin-setup-form">
          <label>Term name<input name="term_name" placeholder="Fall 2026" maxLength={80} required /></label>
          <label>Term starts<input name="starts_on" type="date" required /></label>
          <label>Term ends<input name="ends_on" type="date" required /></label>
          <label>Course code<input name="course_code" placeholder="CS101" maxLength={20} required /></label>
          <label>Course title<input name="course_title" placeholder="Course title" maxLength={120} required /></label>
          <label>Credit hours<input name="credit_hours" type="number" min="0.5" max="6" step="0.5" defaultValue="3" required /></label>
          <label>Section name<input name="section_name" placeholder="DS-2026" maxLength={20} required /></label>
          <button className="button button-primary" type="submit">Save course section <span aria-hidden="true">→</span></button>
        </form>
      </article>

      <article className="course-panel">
        <div className="course-panel-head"><div><span className="eyebrow">STAFF ACCESS</span><h2>Approve university faculty</h2><p>Invite faculty through Supabase Auth first. Then verify their name and official UET address before approving them here. Do not invite student accounts as faculty.</p></div></div>
        {(pendingResult.data ?? []).filter((member) => member.email?.toLowerCase().endsWith("@uet.edu.pk") && !member.email.toLowerCase().endsWith("@student.uet.edu.pk")).length === 0 ? (
          <p className="empty-inline">No pending faculty invitations found.</p>
        ) : (pendingResult.data ?? []).filter((member) => member.email?.toLowerCase().endsWith("@uet.edu.pk") && !member.email.toLowerCase().endsWith("@student.uet.edu.pk")).map((member) => (
          <form action={approveDepartmentMember} className="admin-request" key={`faculty-${member.id}`}>
            <input type="hidden" name="student_id" value={member.id} /><input type="hidden" name="role" value="faculty" />
            <div className="admin-request-identity"><strong>{member.email}</strong><span>Verify the staff member before activating this account.</span></div>
            <label>Verified faculty name<input name="verified_name" minLength={3} maxLength={120} required /></label>
            <button className="button button-primary" type="submit">Approve faculty <span aria-hidden="true">→</span></button>
          </form>
        ))}
      </article>

      <article className="course-panel">
        <div className="course-panel-head"><div><span className="eyebrow">STUDENT ACCESS</span><h2>Review student and CR/GR requests</h2><p>Verify each student against the department roster and student email. Only after verification, add them to the correct section and choose a role.</p></div></div>
        {(pendingResult.data ?? []).filter((member) => !member.email?.toLowerCase().endsWith("@uet.edu.pk") || member.email.toLowerCase().endsWith("@student.uet.edu.pk")).length === 0 ? (
          <p className="empty-inline">No pending student requests.</p>
        ) : (pendingResult.data ?? []).filter((member) => !member.email?.toLowerCase().endsWith("@uet.edu.pk") || member.email.toLowerCase().endsWith("@student.uet.edu.pk")).map((student) => {
          const matchRole = student.registration_no ? legacyRoleByRegistration.get(student.registration_no) : null;
          return <form action={approveDepartmentMember} className="admin-request" key={student.id}>
            <input type="hidden" name="student_id" value={student.id} />
            <div className="admin-request-identity"><strong>{student.full_name}</strong><span>{student.email}</span><span>{student.registration_no ?? "Does not match the saved roster"}{matchRole ? ` · Previous roster role: ${matchRole}` : ""}</span></div>
            <label>Course section<select name="course_offering_id" required defaultValue=""><option value="" disabled>Choose section</option>{(offeringsResult.data ?? []).map((entry) => {
              const course = one(entry.course); const term = one(entry.term);
              return <option key={entry.id} value={entry.id}>{course?.course_code} · {entry.section_name} · {term?.name}</option>;
            })}</select></label>
            <label>Portal role<select name="role" defaultValue="student"><option value="student">Student</option><option value="cr">CR</option><option value="gr">GR</option></select></label>
            <button className="button button-primary" type="submit" disabled={!matchRole || !offeringsResult.data?.length}>Approve and enroll <span aria-hidden="true">→</span></button>
          </form>;
        })}
        {!offeringsResult.data?.length && <p className="notice error-notice" role="note">Create at least one course section before approving student requests.</p>}
        <p className="admin-footnote">Students use one-time email links. UET Hub never uses or stores LMS passwords. A student must match the saved roster to be activated.</p>
      </article>

      <article className="course-panel">
        <div className="course-panel-head"><div><span className="eyebrow">TEACHING ASSIGNMENTS</span><h2>Assign faculty to course sections</h2><p>Only approved faculty accounts appear in this list. Assignments determine which course records the instructor can manage.</p></div></div>
        {!offeringsResult.data?.length ? <p className="empty-inline">Create course sections first.</p> : offeringsResult.data.map((entry) => {
          const course = one(entry.course); const term = one(entry.term);
          return <form action={assignFaculty} className="admin-request" key={`assign-${entry.id}`}>
            <input type="hidden" name="course_offering_id" value={entry.id} />
            <strong>{course?.course_code} · {entry.section_name} · {term?.name}</strong>
            <label>Faculty<select name="faculty_id" defaultValue={entry.faculty_id ?? ""}><option value="">Unassigned</option>{(facultyResult.data ?? []).map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.full_name} · {faculty.email}</option>)}</select></label>
            <button className="button button-primary" type="submit">Save assignment <span aria-hidden="true">→</span></button>
          </form>;
        })}
      </article>
    </section>
  );
}
