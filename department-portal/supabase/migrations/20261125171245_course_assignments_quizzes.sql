-- Course-level assignments, text/link submissions, and auto-graded multiple-choice quizzes.

CREATE TABLE public.course_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_offering_id uuid NOT NULL REFERENCES public.course_offerings(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  instructions text NOT NULL DEFAULT '' CHECK (char_length(instructions) <= 12000),
  due_at timestamptz,
  created_by uuid NOT NULL REFERENCES public.department_profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.course_assignment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.course_assignments(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.department_profiles(id) ON DELETE CASCADE,
  response_text text NOT NULL CHECK (char_length(response_text) BETWEEN 1 AND 12000),
  submission_url text CHECK (submission_url IS NULL OR (char_length(submission_url) <= 2048 AND submission_url ~* '^https?://')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (assignment_id, student_id)
);

CREATE TABLE public.course_assignment_grades (
  submission_id uuid PRIMARY KEY REFERENCES public.course_assignment_submissions(id) ON DELETE CASCADE,
  score numeric(6,2) NOT NULL CHECK (score >= 0),
  out_of numeric(6,2) NOT NULL CHECK (out_of > 0 AND score <= out_of),
  feedback text NOT NULL DEFAULT '' CHECK (char_length(feedback) <= 4000),
  graded_by uuid NOT NULL REFERENCES public.department_profiles(id),
  graded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.course_quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_offering_id uuid NOT NULL REFERENCES public.course_offerings(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  instructions text NOT NULL DEFAULT '' CHECK (char_length(instructions) <= 4000),
  opens_at timestamptz NOT NULL DEFAULT now(),
  closes_at timestamptz NOT NULL,
  created_by uuid NOT NULL REFERENCES public.department_profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (closes_at > opens_at)
);

CREATE TABLE public.course_quiz_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.course_quizzes(id) ON DELETE CASCADE,
  prompt text NOT NULL CHECK (char_length(prompt) BETWEEN 1 AND 2000),
  options jsonb NOT NULL CHECK (jsonb_typeof(options) = 'array' AND jsonb_array_length(options) BETWEEN 2 AND 6),
  sort_order smallint NOT NULL CHECK (sort_order BETWEEN 1 AND 30),
  UNIQUE (quiz_id, sort_order)
);

CREATE TABLE public.course_quiz_answer_keys (
  question_id uuid PRIMARY KEY REFERENCES public.course_quiz_questions(id) ON DELETE CASCADE,
  correct_option smallint NOT NULL CHECK (correct_option BETWEEN 0 AND 5)
);

CREATE TABLE public.course_quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.course_quizzes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.department_profiles(id) ON DELETE CASCADE,
  answers jsonb NOT NULL CHECK (jsonb_typeof(answers) = 'object'),
  score smallint NOT NULL CHECK (score >= 0),
  max_score smallint NOT NULL CHECK (max_score > 0 AND score <= max_score),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quiz_id, student_id)
);

CREATE TABLE private.class_session_codes (
  session_id uuid PRIMARY KEY REFERENCES public.cla