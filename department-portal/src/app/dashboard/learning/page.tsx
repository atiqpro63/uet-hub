import { createClient } from "@/lib/supabase/server";
import { createAssignment, createQuiz, gradeAssignment, submitAssignment, submitQuiz } from "./actions";

type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}
function list<T>(value: T[] | null | undefined): T[] {
  return value ?? [];
}

function messageFor(error: string | undefined) {
  if (error === "role") return "This account does not have permission to do that.";
  if (error === "assignment") return "Check the assignment title, instructions, and due date.";
  if (error === "quiz") return "Check the quiz dates and question format. Use one question per line: Question | option 1 | option 2 | correct option number.";
  if (error === "url") return "Use a full web link beginning with https:// or http://.";
  if (error === "submission") return "Write a response of up to 12,000 characters before submitting.";
  if (error === "late") return "Your response could not be saved. The deadline may have passed, or you may not be enrolled in this course.";
  if (error === "quizsubmit") return "This quiz could not be submitted. It may have closed, or an attempt may already have been used.";
  if (error === "save") return "Your classwork could not be saved. Refresh and check your course access.";
  if (error === "grade") return "Enter a valid score and maximum mark, then try saving the feedback again.";
  return null;
}

function localDate(value: string) {
  return new Date(value).toLocaleString("en-PK", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Karachi",
  });
}

export default async function LearningPage({ searchParams }: PageProps<"/dashboard/learning">) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) return null;

  const { data: profile } = await supabase.from("department_profiles")
    .select("role, account_status").eq("id", userId).maybeSingle();
  if (profile?.account_status !== "active") return null;
  const isStaff = ["faculty", "cr", "gr", "admin"].includes(profile.role);
  const { data: enrollments } = await supabase.from("course_enrollments")
    .select("course_offering_id").eq("student_id", userId);
  const enrolledOfferingIds = new Set((enrollments ?? []).map((entry) => entry.course_offering_id));

  const { data: offerings } = await supabase.from("course_offerings")
    .select("id, section_name, course:department_courses!inner(course_code, title), assignments:course_assignments(id, title, instructions, due_at, submissions:course_assignment_submissions(id, student_id, response_text, submission_url, submitted_at, student:department_profiles!course_assignment_submissions_student_id_fkey(full_name, registration_no), grade:course_assignment_grades(submission_id, score, out_of, feedback, graded_at))), quizzes:course_quizzes(id, title, instructions, opens_at, closes_at, questions:course_quiz_questions(id, prompt, options, sort_order), attempts:course_quiz_attempts(id, student_id, score, max_score, submitted_at, student:department_profiles!course_quiz_attempts_student_id_fkey(full_name, registration_no)))")
    .order("section_name");

  const flash = messageFor(typeof params.error === "string" ? params.error : undefined);
  const score = typeof params.score === "string" && /^\d+$/.te