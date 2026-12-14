# UET Hub — Data Science Class Pilot

This is the separate Next.js/Vercel portal for the first-semester Data Science (DS) class pilot. Other programs are intentionally out of scope for this release.
The Streamlit PF project stays in its own folder and is not changed by this app.
The portal complements the university LMS; the LMS remains the official record
for course registration and grades.

## Who uses it

- **Students** request access with their UET student email and registration
  number, then see their own attendance, timetable, updates, course materials,
  assignments, and quizzes after approval and enrollment.
- **CR/GRs** are assigned by an administrator to a course section. They can use
  only the representative tools allowed for their assigned sections.
- **Faculty** are invited by a department administrator, manually verified,
  approved, and assigned to their sections. They can manage their assigned
  course work and records.
- **Department administrator** is the portal's trusted `admin` role. This may
  be used by the chairman or an explicitly authorized department administrator.
  It approves accounts, manages sections, and assigns faculty and CR/GRs. Do not
  assign this role to a student account.

New accounts cannot grant themselves roles. Student requests must match the
approved roster; staff must be invited through Supabase Auth and independently
verified before approval. UET Hub does not ask for or store LMS passwords.

## Sign-in and student email format

Sign-in uses one-time links sent to a UET mailbox. For a student registration
number such as `2026-XX-XXX`, the current roster format expects
`2026xxxxx@student.uet.edu.pk`. A different official email format must be
recorded in a reviewed roster/schema update before that student can be approved.
The app does not sign in as the LMS or reuse LMS credentials.

Supabase Auth must have email confirmations enabled and a working SMTP provider.
In Auth URL Configuration, set the Site URL to the canonical Vercel production
URL and add the production `/auth/callback` URL, `http://localhost:3000/**`, and
the Vercel preview domain pattern to the redirect allow list. For department
wide use, configure an approved SMTP sender and deliverability before inviting
students; Supabase's default email service is not intended for broad production
traffic.

## Run locally

1. Install Node.js 20.9 or newer.
2. Copy `.env.example` to `.env.local` and set the Supabase project URL,
   publishable key, and local site URL.
3. Run `npm install`, then `npm run dev`.
4. Open `http://localhost:3000`.

Never put a database password or Supabase secret/service-role key in a
`NEXT_PUBLIC_` variable or browser code. Do not commit `.env.local` or private
student data.

## Vercel setup

This folder must be the Vercel project's **Root Directory** (`department-portal`)
because the repository root also contains the separate Streamlit app. Set
`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for
Production, Preview, and Development. Set `NEXT_PUBLIC_SITE_URL` to the
canonical production URL for Production and `http://localhost:3000` for local
development. Preview sign-in callbacks use Vercel's generated deployment URL.

## Database and data readiness

Apply all migrations in `supabase/migrations` in timestamp order to the intended
Supabase project. Existing migrations provide profiles, course sections,
enrollments, timetables, attendance with an audit trail, updates, private study
materials, assignments, quizzes, and row-level security. Keep the Supabase
project ID and the Vercel environment variables matched.

At the last review, the existing database had 51 roster entries but no course
sections or enrollments. That is not yet a whole-department rollout. Before
students use the live portal, confirm the complete approved roster, set up
terms, courses, sections, faculty, timetables, and enrollments. The current
roster migration copies only compatible legacy class records; it does not
automatically add every department student. Import roster data without the
generated `university_email` column and verify the import before opening access.

## Main code flow

1. Students request a one-time link with their UET email and registration
   number. Supabase creates a pending student profile; the database verifies the
   email/registration pair against the roster before the admin can approve it.
2. Staff accounts are invited from Supabase Auth. An administrator verifies the
   person's official address and identity, approves faculty, then assigns each
   faculty member to course sections.
3. Department admins approve students and set their course enrollment and CR/GR
   assignments. User metadata is never used to authorize a role.
4. The app accesses Postgres using each person's Supabase session. Row-level
   security checks profile status, enrollment, faculty assignment, and section
   representative assignments on every protected request.

The `src/app/dashboard` folder contains the portal pages and server actions;
`src/lib/supabase` creates authenticated clients; `supabase/migrations` contains
the schema and access rules.
