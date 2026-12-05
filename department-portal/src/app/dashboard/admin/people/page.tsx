import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { addStudentCourse, removeStudentCourse, sendMemberInvite, updateDepartmentMember } from "./actions";

type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null { return Array.isArray(value) ? value[0] ?? null : value; }

export default async function PeopleManagementPage({ searchParams }: PageProps<"/dashboard/admin/people">) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) redirect("/login");
  const { data: current } = await supabase.from("department_profiles")
    .select("role,account_status").eq("id", userId).maybeSingle();
  const isOwner = current?.role === "owner";
  if (!["admin","owner"].includes(current?.role ?? "") || current?.account_status !== "active") redirect("/dashboard");

  const [peopleResult, offeringsResult, attendanceResult, auditResult] = await Promise.all([
    supabase.from("department_profiles")
      .select("id,email,registration_no,full_name,role,account_status,created_at")
      .order("role").order("full_name"),
    supabase.from("course_offerings")
      .select("id,section_name,program_code,cohort_year,instructor_name,course:department_courses!inner(course_code,title),term:academic_terms!inner(name,is_current)")
      .eq("term.is_current",true).order("section_name"),
    supabase.from("class_attendance").select("student_id,status"),
    supabase.from("department_admin_audit").select("id,actor_id,target_profile_id,action,details,created_at").order("created_at",{ascending:false}).limit(30),
  ]);

  const people = peopleResult.data ?? [];
  const ids = people.map((person) => person.id);
  const enrollmentResult = ids.length
    ? await supabase.from("course_enrollments")
      .select("student_id,course_offering_id,offering:course_offerings!inner(id,section_name,program_code,course:department_courses!inner(course_code,title),term:academic_terms!inner(name))")
      .in("student_id",ids)
    : null;
  const enrollments = enrollmentResult?.data ?? [];
  const attendance = new Map<string,{present:number;late:number;absent:number;excused:number}>();
  for (const mark of attendanceResult.data ?? []) {
    const currentCount = attendance.get(mark.student_id) ?? {present:0,late:0,absent:0,excused:0};
    if (mark.status in currentCount) currentCount[mark.status as keyof typeof currentCount] += 1;
    attendance.set(mark.student_id,currentCount);
  }
  const offerings = offeringsResult.data ?? [];
  const errorText = params.error === "invite" ? "The invite could not be sent. Check the email, student roster match, and account type." : params.error === "member" ? "Member details could not be saved." : params.error === "role" ? "Only the owner can change administrator roles." : params.error === "self" ? "You cannot suspend your own account." : params.error === "course" ? "Course assignment failed. Check that the student and class program/cohort match." : null;

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div><span className="eyebrow"><span className="eyebrow-dot" /> PEOPLE & ACCESS</span><h1>Manage your department.</h1></div>
        <p>Review every account, see each student’s current courses and attendance totals, update access, and maintain course enrolments.</p>
      </div>
      {params.invited === "1" && <p className="notice success-notice" role="status">A secure sign-in link was sent. The new account will appear here after the recipient verifies it.</p>}
      {params.saved === "1" && <p className="notice success-notice" role="status">Member details updated.</p>}
      {params.course === "1" && <p className="notice success-notice" role="status">Course enrolment updated. Attendance history was preserved.</p>}
      {errorText && <p className="notice error-notice" role="alert">{errorText}</p>}
      <article className="course-panel">
        <div className="course-panel-head"><div><span className="eyebrow">NEW ACCOUNT</span><h2>Invite a student, faculty member{isOwner ? ", or admin" : ""}</h2><p>UET Hub sends a one-time secure sign-in link. Students must match the saved roster. Faculty must use an official UET email. The account stays pending until approved.</p></div></div>
        <form action={sendMemberInvite} className="admin-setup-form">
          <label>Email address<input name="email" type="email" placeholder="name@uet.edu.pk" maxLength={254} required /></label>
          <label>Account type<select name="invite_role" defaultValue="student"><option value="student">Student</option><option value="faculty">Faculty</option>{isOwner && <option value="admin">Administrator</option>}</select></label>
          <label>Student registration number<input name="registration_no" placeholder="2026-DS-308 (students only)" maxLength={20} /></label>
          <button className="button button-primary" type="submit">Send secure invite <span aria-hidden="true">→</span></button>
        </form>
      </article>

      <div className="dashboard-header"><div><span className="eyebrow">DIRECTORY</span><h2>{people.length} department accounts</h2></div><p>Administrators can manage students and faculty. Only the owner can appoint or remove administrators.</p></div>
      {people.map((person) => {
        const memberCourses = enrollments.filter((entry) => entry.student_id === person.id);
        const counts = attendance.get(person.id) ?? {present:0,late:0,absent:0,excused:0};
        const isProtected = person.role === "owner" || person.role === "admin";
        return (
          <article className="course-panel" key={person.id}>
            <div className="course-panel-head">
              <div>
                <span className="eyebrow">{person.role.toUpperCase()} · {person.account_status.toUpperCase()}</span>
                <h2>{person.full_name}</h2>
                <p>{person.email} · {person.registration_no ?? "No registration number"}</p>
              </div>
              <span className="identity-role">{memberCourses.length} current courses</span>
            </div>
            <div className="attendance-summary">
              <article><span>PRESENT</span><strong>{counts.present}</strong><small>Attendance marks</small></article>
              <article><span>LATE</span><strong>{counts.late}</strong><small>Attendance marks</small></article>
              <article><span>ABSENT</span><strong>{counts.absent}</strong><small>Attendance marks</small></article>
              <article><span>EXCUSED</span><strong>{counts.excused}</strong><small>Attendance marks</small></article>
            </div>
            <div className="course-panel-head"><div><span className="eyebrow">CURRENT COURSES</span><h3>Enrolled subjects</h3></div></div>
            {memberCourses.length ? memberCourses.map((entry) => {
              const offering = one(entry.offering); const course = one(offering?.course); const term = one(offering?.term);
              return <div className="admin-request" key={entry.course_offering_id}>
                <div className="admin-request-identity"><strong>{course?.course_code} · {course?.title}</strong><span>{offering?.program_code} {offering?.section_name} · {term?.name}</span></div>
                <form action={removeStudentCourse}><input type="hidden" name="student_id" value={person.id}/><input type="hidden" name="course_offering_id" value={entry.course_offering_id}/><button className="button button-quiet" type="submit">Remove course</button></form>
              </div>;
            }) : <p className="empty-inline">No current course enrolments.</p>}
            {person.role === "student" || person.role === "cr" || person.role === "gr" ? (
              <form action={addStudentCourse} className="admin-request">
                <input type="hidden" name="student_id" value={person.id}/>
                <label>Add subject<select name="course_offering_id" required defaultValue=""><option value="" disabled>Choose current offering</option>{offerings.map((entry) => { const course=one(entry.course); const term=one(entry.term); return <option key={entry.id} value={entry.id}>{entry.program_code} · {course?.course_code} · Section {entry.section_name} · {term?.name}</option>; })}</select></label>
                <button className="button button-primary" type="submit">Add course</button>
              </form>
            ) : null}
            <form action={updateDepartmentMember} className="admin-request">
              <input type="hidden" name="member_id" value={person.id}/>
              <label>Display name<input name="full_name" defaultValue={person.full_name} maxLength={120} required/></label>
              {(person.role === "student" || person.role === "cr" || person.role === "gr") && <label>Registration number<input name="registration_no" defaultValue={person.registration_no ?? ""} maxLength={20} required/></label> }
              {isOwner || !isProtected ? <label>Account status<select name="account_status" defaultValue={person.account_status}><option value="active">Active</option><option value="suspended">Suspended</option><option value="pending">Pending review</option></select></label> : <input type="hidden" name="account_status" value={person.account_status}/>}
              {isOwner && person.role !== "owner" ? <label>Role<select name="role" defaultValue={person.role}><option value="student">Student</option><option value="cr">CR</option><option value="gr">GR</option><option value="faculty">Faculty</option><option value="admin">Administrator</option></select></label> : <input type="hidden" name="role" value={person.role}/>}
              <button className="button button-primary" type="submit">Save member</button>
            </form>
            {isProtected && !isOwner ? <p className="admin-footnote">Administrator accounts can only be suspended or reassigned by the owner.</p> : null}
            {person.role === "student" && <p className="admin-footnote">To review or correct individual class marks, use the Attendance page. Changes there are recorded in the attendance audit log.</p>}
          </article>
        );
      })}
        <article className="course-panel">
      <div className="course-panel-head"><div><span className="eyebrow">AUDIT HISTORY</span><h2>Recent department changes</h2><p>Account, course enrolment, and attendance edits are recorded for accountability.</p></div></div>
      {auditResult.data?.length ? auditResult.data.map((event) => <div className="admin-request" key={event.id}><div className="admin-request-identity"><strong>{event.action}</strong><span>{event.target_profile_id ?? "Department-wide"} · {new Date(event.created_at).toLocaleString("en-PK",{timeZone:"Asia/Karachi"})}</span></div><small>{JSON.stringify(event.details)}</small></div>) : <p className="empty-inline">No changes recorded yet.</p>}
    </article>
      <article className="course-panel">
        <div className="course-panel-head"><div><span className="eyebrow">AUDIT HISTORY</span><h2>Recent department changes</h2><p>Account, course enrolment, and attendance edits are recorded for accountability.</p></div></div>
        {auditResult.data?.length ? auditResult.data.map((event) => <div className="admin-request" key={event.id}><div className="admin-request-identity"><strong>{event.action}</strong><span>{event.target_profile_id ?? "Department-wide"} · {new Date(event.created_at).toLocaleString("en-PK",{timeZone:"Asia/Karachi"})}</span></div><small>{JSON.stringify(event.details)}</small></div>) : <p className="empty-inline">No changes recorded yet.</p>}
      </article>
    </section>
  );
}
