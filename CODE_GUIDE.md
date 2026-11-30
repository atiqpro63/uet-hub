# UET Hub Code Guide

This guide is for explaining the PF project. You do not need to memorize every
line. Explain the main flow, then describe the page or function you are showing.

## What the app does

UET Hub is a small class portal. Students can see the timetable, notices,
attendance and study links. The CR/GR pages can open an attendance PIN, view the
class summary, and post class updates and links. Course registration stays in
the university LMS.

## Short presentation explanation

> “The app is written in Python with Streamlit. Streamlit displays the pages
> and input forms. The app connects to Supabase Postgres to read the class
> roster and save accounts, timetable, notices, and attendance. Students use a
> separate UET Hub password. The role comes from the saved roster, so a student
> cannot choose CR or GR. The navigation shows pages based on that role.”

## How the program runs

1. **Imports and settings:** Load Streamlit, the database connector, and Python
   tools for password hashing, date handling, secure random PINs, and CSV files.
2. **Database connection:** `init_db_pool()` connects to Supabase. The private
   connection settings come from `.streamlit/secrets.toml`.
3. **Database helper:** `execute_query()` runs a database command. It returns
   rows for a read, or saves a change when `commit=True`.
4. **Account security:** `hash_pass()` stores a salted password hash.
   `verify_pass()` checks the password at sign-in and upgrades older hashes.
5. **Sign-in and sign-up:** Registration details are matched to the saved
   Supabase class roster. The roster supplies the student's name and role.
6. **Navigation:** Students see class pages. A roster role of CR or GR also
   shows the representative control room.
7. **Pages:** Each page reads or changes the records it needs, then Streamlit
   displays the result.

## Important functions and ideas

- **`execute_query(query, params=(), commit=False)`** — sends SQL to Supabase.
  User input is passed separately in `params`, which avoids building SQL by
  joining user text into a query.
- **`hash_pass(password)`** — turns a password into a salted PBKDF2-SHA256 hash.
  The original password is not saved in the database.
- **`verify_pass(password, stored_hash)`** — compares a sign-in password to its
  saved hash. It also upgrades an older SHA-256 password after a correct login.
- **`st.session_state`** — remembers which account is signed in while a person
  uses the app.
- **`st.form(...)`** — groups input fields and handles them when the user
  presses the form button.
- **`?` in SQL** — marks where a value goes. `execute_query()` changes these to
  the placeholder format required by the Postgres connector.

## Main database tables

- `department_roster`: approved registration numbers, names, and class roles.
- `users`: UET Hub accounts and password hashes.
- `attendance`: each student's attendance marks.
- `attendance_sessions`: temporary PIN sessions opened by CR/GR.
- `timetable`: class schedule.
- `academic_events`: assignment, quiz, lab-task, and announcement deadlines.
- `study_resources`: links to class material.

## Installed libraries

The project needs only two third-party packages:

- `streamlit` builds the interface.
- `psycopg2-binary` connects Python to Supabase Postgres.

Password hashing, secure random numbers, dates, and CSV writing use Python's
built-in modules. `pandas` was removed; tables and attendance calculations now
use regular Python lists and dictionaries.

## A simple live demo order

1. Sign in as a student and show the timetable and upcoming class updates.
2. Open the student's attendance summary.
3. Sign in with the approved CR/GR account and open an attendance PIN session.
4. Show the class summary and explain how the roster role controls the page.
5. Post a sample notice or study link.

Use fake sample attendance when presenting. The real roster and attendance are
class information; do not show them to people who should not have access.

