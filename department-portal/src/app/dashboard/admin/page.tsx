import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { approveDepartmentMember, assignFaculty, configureOffering, createClassOffering } from "./actions";
import BulkSubjectRegistration from "./bulk-subject-registration";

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
  if (error === "program") return "Choose a valid admission year for the DS class.";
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

  const [pendingResult, rosterResult, offeringsResult, facultyResult, studentsResult] = await Promise.all([
    supabase.from("department_profiles")
      .select("id, email, registration_no, full_name, class_section, created_at")
      .eq("account_status", "pending").order("created_at", { ascending: true }),
    supabase.from("department_roster").select("registration_no, legacy_role"),
    supabase.from("course_offerings")
      .select("id, section_name, faculty_id, program_code, cohort_year, course:department_courses!inner(course_code, title), term:academic_terms!inner(name, is_current)")
      .eq("program_code", "DS")
      .order("section_name"),
    supabase.from("department_profiles").select("id, full_name, email")
      .eq("role", "faculty").eq("account_status", "active").order("full_name"),
    supabase.from("department_profiles").select("id, full_name, registration_no")
      .in("role", ["student", "cr", "gr"]).eq("account_status", "active").order("registration_no"),
  ]);
  const legacyRoleByRegistration = new Map((rosterResult.data ?? []).map((entry) => [entry.registration_no, entry.legacy_role]));
  const allPending = pendingResult.data ?? [];
  const pendingStudents = allPending.filter((member) => /^20\d{2}-DS-\d{3}$/.test(member.registration_no ?? "") && member.email?.toLowerCase().endsWith("@student.uet.edu.pk"));
  const requestQuery = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const matchingStudents = pendingStudents.filter((student) =>
    [student.full_name, student.registration_no, student.email].join(" ").toLowerCase().includes(requestQuery.toLowerCase())
  );
  const requestPageCount = Math.max(1, Math.ceil(matchingStudents.length / 20));
  const requestPage = Math.min(requestPageCount, Math.max(1, Number.parseInt(typeof params.requests_page === "string" ? params.requests_page : "1", 10) || 1));
  const visiblePendingStudents = matchingStudents.slice((requestPage - 1) * 20, requestPage * 20);
  const pendingFaculty = allPending.filter((member) => member.email?.toLowerCase().endsWith("@uet.edu.pk") && !member.email.toLowerCase().endsWith("@student.uet.edu.pk"));
  const flash = errorMessage(typeof params.error === "string" ? params.error : undefined);

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div><span className="eyebrow"><span className="eyebrow-dot" /> DS CLASS ADMIN</span><h1>Manage DS class access.</h1></div>
        <p>Set up first-semester DS course sections, verify requests against the DS roster, assign teaching staff, and appoint CR/GRs.</p>
      </div>
      <nav className="workspace-jump-nav" aria-label="Class administration sections">
        <a href="#student-requests">Student requests</a><a href="#faculty-requests">Faculty approvals</a>
        <a href="#subject-registration">Subject registration</a><a href="#faculty-assignments">Faculty assignments</a>
        <a href="#course-setup">Course setup</a>
      </nav>
      {params.created === "1" && <p className="notice success-notice" role="status">Course section saved.</p>}
      {params.approved === "student" && <p className="notice success-notice" role="status">Student approved. They will choose their own subjects after signing in.</p>}
      {params.approved === "faculty" && <p className="notice success-notice" role="status">Faculty account approved. Assign them to a course section below.</p>}
      {params.subjects === "1" && <p className="notice success-notice" role="status">Selected subjects were approved for the student.</p>}
      {params.faculty === "1" && <p className="notice success-notice" role="status">Faculty assignment saved.</p>}
      {params.mapped === "1" && <p className="notice success-notice" role="status">Class mapping saved. Matching students can now see this subject in their selection page.</p>}
      {flash && <p className="notice error-notice" role="alert">{flash}</p>}
      {params.error === "subjects" && <p className="notice error-notice" role="alert">Could not approve these subjects. Check the student and current class sections, then try again.</p>}

      <article id="course-setup" className="course-panel">
        <div className="course-panel-head"><div><span className="eyebrow">COURSE SETUP</span><h2>Create a term and course section</h2><p>Create the current DS class courses here, then publish the class timetable.</p></div></div>
        <form action={createClassOffering} className="admin-setup-form">
          <label>Term name<input name="term_name" placeholder="Fall 2026" maxLength={80} required /></label>
          <label>Term starts<input name="starts_on" type="date" required /></label>
          <label>Term ends<input name="ends_on" type="date" required /></label>
          <label>Course code<input name="course_code" placeholder="CS101" maxLength={20} required /></label>
          <label>Course title<input name="course_title" placeholder="Course title" maxLength={120} required /></label>
          <label>Credit hours<input name="credit_hours" type="number" min="0.5" max="6" step="0.5" defaultValue="3" required /></label>
          <label>Class<input value="Data Science (DS)" readOnly /><input type="hidden" name="program_code" value="DS" /></label>
          <label>Admission year<input name="cohort_year" type="number" min="2000" max="2099" placeholder="2026" required /></label>
          <label>Section name<input name="section_name" placeholder="A" maxLength={20} required /></label>
          <button className="button button-primary" type="submit">Save course section <span aria-hidden="true">→</span></button>
        </form>
      </article>

      <article id="faculty-requests" className="course-panel">
        <div className="course-panel-head"><div><span className="eyebrow">STAFF ACCESS</span><h2>Approve university faculty</h2><p>Invite faculty through Supabase Auth first. Then verify their name and official UET address before approving them here. Do not invite student accounts as faculty.</p></div></div>
        {pendingFaculty.length === 0 ? (
          <p className="empty-inline">No pending faculty invitations found.</p>
        ) : pendingFaculty.map((member) => (
          <form action={approveDepartmentMember} className="admin-request" key={`faculty-${member.id}`}>
            <input type="hidden" name="student_id" value={member.id} /><input type="hidden" name="role" value="faculty" />
            <div className="admin-request-identity"><strong>{member.email}</strong><span>Verify the staff member before activating this account.</span></div>
            <label>Verified faculty name<input name="verified_name" minLength={3} maxLength={120} required /></label>
            <button className="button button-primary" type="submit">Approve faculty <span aria-hidden="true">→</span></button>
          </form>
        ))}
      </article>

      <article id="student-requests" className="course-panel">
        <div className="course-panel-head"><div><span className="eyebrow">STUDENT ACCESS</span><h2>Review DS student and CR/GR requests</h2><p>Verify each student against the DS class roster and student email. Approved accounts are enrolled in the DS class. Select a course only when appointing a CR or GR.</p></div></div>
        <form className="workspace-search" method="get" action="/dashboard/admin#student-requests"><label>Find a pending student<input type="search" name="q" defaultValue={requestQuery} placeholder="Name, roll number or email" /></label><button className="button button-primary" type="submit">Search</button>{requestQuery && <Link href="/dashboard/admin#student-requests" prefetch={false}>Clear</Link>}</form>
        {matchingStudents.length === 0 ? (
          <p className="empty-inline">{requestQuery ? "No matching requests." : "No pending student requests."}</p>
        ) : visiblePendingStudents.map((student) => {
          const matchRole = student.registration_no ? legacyRoleByRegistration.get(student.registration_no) : null;
          return <form action={approveDepartmentMember} className="admin-request" key={student.id}>
            <input type="hidden" name="student_id" value={student.id} />
            <div className="admin-request-identity"><strong>{student.full_name}</strong><span>{student.email}</span><span>{student.registration_no ?? "Does not match the saved roster"} · {student.class_section ?? "DS-26 (Fall)"}{matchRole ? ` · Previous roster role: ${matchRole}` : ""}</span></div>
            <label>Representative course (CR/GR only)<select name="course_offering_id" defaultValue=""><option value="">Not needed for a regular student</option>{(offeringsResult.data ?? []).map((entry) => {
              const course = one(entry.course); const term = one(entry.term);
              return <option key={entry.id} value={entry.id}>{course?.course_code} · {entry.section_name} · {term?.name}</option>;
            })}</select></label>
            <label>Portal role<select name="role" defaultValue="student"><option value="student">Student</option><option value="cr">CR</option><option value="gr">GR</option></select></label>
            <button className="button button-primary" type="submit" disabled={!matchRole}>Approve account <span aria-hidden="true">→</span></button>
          </form>;
        })}
        
        {requestPageCount > 1 && <nav className="attendance-pagination" aria-label="Student request pages">
          {requestPage > 1 && <Link prefetch={false} href={`/dashboard/admin?requests_page=${requestPage - 1}&q=${encodeURIComponent(requestQuery)}#student-requests`}>← Previous</Link>}
          <span>Page {requestPage} of {requestPageCount} · {matchingStudents.length} requests</span>
          {requestPage < requestPageCount && <Link prefetch={false} href={`/dashboard/admin?requests_page=${requestPage + 1}&q=${encodeURIComponent(requestQuery)}#student-requests`}>Next →</Link>}
        </nav>}
        <p className="admin-footnote">Students use one-time email links. UET Hub never uses or stores LMS passwords. A student must match the saved roster to be activated.</p>
      </article>

      <div id="subject-registration"><BulkSubjectRegistration
        students={(studentsResult.data ?? []).filter((student) => student.registration_no).map((student) => ({
          id: student.id, name: student.full_name ?? "Student", registration: student.registration_no!,
        }))}
        offerings={(offeringsResult.data ?? []).flatMap((entry) => {
          const course = one(entry.course); const term = one(entry.term);
          return course && term?.is_current && entry.cohort_year ? [{
            id: entry.id, code: course.course_code, title: course.title,
            section: entry.section_name, cohort: entry.cohort_year, term: term.name,
          }] : [];
        })}
      /></div>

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
            <div className="course-panel-head"><div><span className="eyebrow">DS COHORT</span><h2>Set the class year for each course</h2><p>These course sections belong to the current Data Science class pilot.</p></div></div>
            {courseGroups.map((group) => {
              const entry = group[0]; const course = one(entry.course); const term = one(entry.term);
              return <form action={configureOffering} className="admin-request" key={`class-${entry.id}`}>
                {group.map((item) => <input key={item.id} type="hidden" name="course_offering_id" value={item.id} />)}
                <strong>{course?.course_code} · {course?.title} · Section {entry.section_name} · {term?.name}</strong>
                <label>Class<input value="Data Science (DS)" readOnly /><input type="hidden" name="program_code" value="DS" /></label>
                <label>Admission year<input name="cohort_year" type="number" min="2000" max="2099" defaultValue={entry.cohort_year ?? 2026} required /></label>
                <button className="button button-primary" type="submit">Save class mapping <span aria-hidden="true">→</span></button>
              </form>;
            })}
          </article>
          <article id="faculty-assignments" className="course-panel">
            <div className="course-panel-head"><div><span className="eyebrow">TEACHING ASSIGNMENTS</span><h2>Assign faculty to DS courses</h2><p>Choose the faculty member responsible for this Data Science course section.</p></div></div>
            {!courseGroups.length ? <p className="empty-inline">Create course sections first.</p> : courseGroups.map((group) => {
              const entry = group[0]; const course = one(entry.course); const term = one(entry.term);
              const facultyIds = new Set(group.map((item) => item.faculty_id).filter(Boolean));
              const currentFaculty = facultyIds.size === 1 ? [...facultyIds][0] : "";
              return <form action={assignFaculty} className="admin-request" key={`faculty-${entry.id}`}>
                {group.map((item) => <input key={item.id} type="hidden" name="course_offering_id" value={item.id} />)}
                <strong>{course?.course_code} · Section {entry.section_name} · {term?.name}</strong>
                <label>Faculty<select name="faculty_id" defaultValue={currentFaculty}><option value="">Unassigned</option>{(facultyResult.data ?? []).map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.full_name} · {faculty.email}</option>)}</select></label>
                <input type="hidden" name="program_scope" value="DS" /><span className="identity-role">Data Science (DS)</span>
                <button className="button button-primary" type="submit">Save faculty assignment <span aria-hidden="true">→</span></button>
              </form>;
            })}
          </article>
        </>;
      })()}
    </section>
  );
}
