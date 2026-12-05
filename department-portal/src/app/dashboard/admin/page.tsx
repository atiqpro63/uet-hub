import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { approveDepartmentMember, assignFaculty, configureOffering, createClassOffering } from "./actions";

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
  if (error === "program") return "Choose a valid program and admission year for this class.";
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
  if (!profile || !["admin","owner"].includes(profile.role) || profile.account_status !== "active") redirect("/dashboard");

  const [pendingResult, rosterResult, offeringsResult, facultyResult] = await Promise.all([
    supabase.from("department_profiles")
      .select("id, email, registration_no, full_name, created_at")
      .eq("account_status", "pending").order("created_at", { ascending: true }),
    supabase.from("department_roster").select("registration_no, legacy_role"),
    supabase.from("course_offerings")
      .select("id, section_name, faculty_id, program_code, cohort_year, course:department_courses!inner(course_code, title), term:academic_terms!inner(name)")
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
        <p>Set up course sections and their program/cohort, verify account requests, assign faculty, and appoint CR/GRs. Students choose their own subjects after their first sign-in.</p>
      </div>
      {params.created === "1" && <p className="notice success-notice" role="status">Course section saved.</p>}
      {params.approved === "student" && <p className="notice success-notice" role="status">Student approved. They will choose their own subjects after signing in.</p>}
      {params.approved === "faculty" && <p className="notice success-notice" role="status">Faculty account approved. Assign them to a course section below.</p>}
      {params.faculty === "1" && <p className="notice success-notice" role="status">Faculty assignment saved.</p>}
      {params.mapped === "1" && <p className="notice success-notice" role="status">Class mapping saved. Matching students can now see this subject in their selection page.</p>}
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
          <label>Program<select name="program_code" required defaultValue=""><option value="" disabled>Choose program</option><option value="DS">DS</option><option value="CYS">CYS</option></select></label>
          <label>Admission year<input name="cohort_year" type="number" min="2000" max="2099" placeholder="2026" required /></label>
          <label>Section name<input name="section_name" placeholder="A" maxLength={20} required /></label>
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
        <div className="course-panel-head"><div><span className="eyebrow">STUDENT ACCESS</span><h2>Review student and CR/GR requests</h2><p>Verify each student against the department roster and student email. Approved students choose all their own subjects after sign-in. Select a course only when appointing a CR or GR.</p></div></div>
        {(pendingResult.data ?? []).filter((member) => !member.email?.toLowerCase().endsWith("@uet.edu.pk") || member.email.toLowerCase().endsWith("@student.uet.edu.pk")).length === 0 ? (
          <p className="empty-inline">No pending student requests.</p>
        ) : (pendingResult.data ?? []).filter((member) => !member.email?.toLowerCase().endsWith("@uet.edu.pk") || member.email.toLowerCase().endsWith("@student.uet.edu.pk")).map((student) => {
          const matchRole = student.registration_no ? legacyRoleByRegistration.get(student.registration_no) : null;
          return <form action={approveDepartmentMember} className="admin-request" key={student.id}>
            <input type="hidden" name="student_id" value={student.id} />
            <div className="admin-request-identity"><strong>{student.full_name}</strong><span>{student.email}</span><span>{student.registration_no ?? "Does not match the saved roster"}{matchRole ? ` · Previous roster role: ${matchRole}` : ""}</span></div>
            <label>Representative course (CR/GR only)<select name="course_offering_id" defaultValue=""><option value="">Not needed for a regular student</option>{(offeringsResult.data ?? []).map((entry) => {
              const course = one(entry.course); const term = one(entry.term);
              return <option key={entry.id} value={entry.id}>{course?.course_code} · {entry.section_name} · {term?.name}</option>;
            })}</select></label>
            <label>Portal role<select name="role" defaultValue="student"><option value="student">Student</option><option value="cr">CR</option><option value="gr">GR</option></select></label>
            <button className="button button-primary" type="submit" disabled={!matchRole}>Approve account <span aria-hidden="true">→</span></button>
          </form>;
        })}
        
        <p className="admin-footnote">Students use one-time email links. UET Hub never uses or stores LMS passwords. A student must match the saved roster to be activated.</p>
      </article>

      {(() => {
        const grouped = new Map<string, NonNullable<typeof offeringsResult.data>>();
        for (const entry of offeringsResult.data ?? []) {
          const course = one(entry.course); const term = one(entry.term);
          const key = [course?.course_code, entry.section_name, term?.name].join("|");
          grouped.set(key, [...(grouped.get(key) ?? []), entry]);
        }
        const courseGroups = [...grouped.values()];
        return <>
          <article className="course-panel">
            <div className="course-panel-head"><div><span className="eyebrow">CLASS MAPPING</span><h2>Assign each course to a class</h2><p>Each course section appears once. Choose DS, CYS, or both; the student groups remain separate in the database.</p></div></div>
            {courseGroups.map((group) => {
              const entry = group[0]; const course = one(entry.course); const term = one(entry.term);
              const programs = new Set(group.map((item) => item.program_code));
              const current = programs.has("DS") && programs.has("CYS") ? "BOTH" : programs.has("CYS") ? "CYS" : "DS";
              return <form action={configureOffering} className="admin-request" key={`class-${entry.id}`}>
                {group.map((item) => <input key={item.id} type="hidden" name="course_offering_id" value={item.id} />)}
                <strong>{course?.course_code} · {course?.title} · Section {entry.section_name} · {term?.name}</strong>
                <label>Class<select name="program_code" defaultValue={current} required><option value="DS">DS</option><option value="CYS">CYS</option><option value="BOTH">Both DS and CYS</option></select></label>
                <label>Admission year<input name="cohort_year" type="number" min="2000" max="2099" defaultValue={entry.cohort_year ?? 2026} required /></label>
                <button className="button button-primary" type="submit">Save class mapping <span aria-hidden="true">→</span></button>
              </form>;
            })}
          </article>
          <article className="course-panel">
            <div className="course-panel-head"><div><span className="eyebrow">TEACHING ASSIGNMENTS</span><h2>Assign faculty by class</h2><p>Choose a faculty member and specify whether they teach DS, CYS, or both for this course section.</p></div></div>
            {!courseGroups.length ? <p className="empty-inline">Create course sections first.</p> : courseGroups.map((group) => {
              const entry = group[0]; const course = one(entry.course); const term = one(entry.term);
              const facultyIds = new Set(group.map((item) => item.faculty_id).filter(Boolean));
              const currentFaculty = facultyIds.size === 1 ? [...facultyIds][0] : "";
              const programs = new Set(group.map((item) => item.program_code));
              const currentScope = programs.has("DS") && programs.has("CYS") ? "BOTH" : programs.has("CYS") ? "CYS" : "DS";
              return <form action={assignFaculty} className="admin-request" key={`faculty-${entry.id}`}>
                {group.map((item) => <input key={item.id} type="hidden" name="course_offering_id" value={item.id} />)}
                <strong>{course?.course_code} · Section {entry.section_name} · {term?.name}</strong>
                <label>Faculty<select name="faculty_id" defaultValue={currentFaculty}><option value="">Unassigned</option>{(facultyResult.data ?? []).map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.full_name} · {faculty.email}</option>)}</select></label>
                <label>Teaching class<select name="program_scope" defaultValue={currentScope}><option value="DS">DS only</option><option value="CYS">CYS only</option><option value="BOTH">Both DS and CYS</option></select></label>
                <button className="button button-primary" type="submit">Save faculty assignment <span aria-hidden="true">→</span></button>
              </form>;
            })}
          </article>
        </>;
      })()}
    </section>
  );
}
