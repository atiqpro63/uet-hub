# Installed packages used by the app.
import streamlit as st
import psycopg2
from psycopg2 import pool

# Python's built-in modules for passwords, dates, links, and CSV files.
import hashlib
import hmac
import secrets
import base64
import csv
import io
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from urllib.parse import urlparse

# ==============================================================================
# 1. PAGE SETUP & GLOBAL STYLING
# ==============================================================================
st.set_page_config(
    page_title="UET Hub | Class Portal",
    page_icon="🟢",
    layout="wide",
    initial_sidebar_state="expanded"
)

# Official Semester Subject Offerings
SEMESTER_SUBJECTS = [
    "Programming Fundamentals",
    "Programming Fundamentals (LAB)",
    "Discrete Mathematical Structures",
    "Applications of Information & Communication Technologies",
    "Applications of Information & Communication Technologies (LAB)",
    "Applied Physics",
    "Applied Physics (LAB)",
    "Calculus I",
    "Basic Mathematics"
]
PAKISTAN_TIME = ZoneInfo("Asia/Karachi")

# ==============================================================================
# 2. DATABASE CONFIGURATION & CONNECTION POOL
# ==============================================================================
@st.cache_resource
def init_db_pool():
    """Create a small thread-safe pool for the server-side Supabase database connection."""
    db_config = st.secrets["postgres"]
    return psycopg2.pool.ThreadedConnectionPool(
        minconn=1,
        maxconn=3,
        host=db_config["host"],
        port=db_config["port"],
        dbname=db_config["dbname"],
        user=db_config["user"],
        password=db_config["password"],
        sslmode="require"
    )

try:
    pg_pool = init_db_pool()
except Exception as e:
    # Do not show connection strings or infrastructure details in the browser.
    st.error("UET Hub could not connect to its class database. Check the private Streamlit secrets file and try again.")
    st.stop()

def execute_query(query, params=(), commit=False):
    """Executes SQL statements using psycopg2 %s placeholders via connection pooling."""
    conn = pg_pool.getconn()
    result = None
    try:
        pg_query = query.replace("?", "%s")
        with conn.cursor() as cur:
            cur.execute(pg_query, params)
            if commit:
                conn.commit()
                result = True
            else:
                result = cur.fetchall()
    except Exception as err:
        conn.rollback()
        raise err
    finally:
        pg_pool.putconn(conn)
    return result


def show_table(records, column_names):
    """Turn database rows into a labeled table for Streamlit."""
    rows = [dict(zip(column_names, record)) for record in records]
    st.dataframe(rows, use_container_width=True, hide_index=True)

def hash_pass(password: str) -> str:
    """Hash a password with PBKDF2-SHA256 and a unique random salt."""
    rounds = 600_000
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, rounds)
    salt_text = base64.urlsafe_b64encode(salt).decode("ascii").rstrip("=")
    digest_text = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")
    return f"$pbkdf2_sha256${rounds}${salt_text}${digest_text}"


def verify_pass(password: str, stored_hash: str) -> tuple[bool, bool]:
    """Return (valid, needs_upgrade), including legacy SHA-256 hashes."""
    if stored_hash.startswith("$pbkdf2_sha256$"):
        try:
            _, algorithm, rounds_text, salt_text, digest_text = stored_hash.split("$")
            if algorithm != "pbkdf2_sha256":
                return False, False
            rounds = int(rounds_text)
            if rounds < 100_000 or rounds > 2_000_000:
                return False, False
            salt = base64.urlsafe_b64decode(salt_text + "=" * (-len(salt_text) % 4))
            expected = base64.urlsafe_b64decode(digest_text + "=" * (-len(digest_text) % 4))
            actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, rounds)
            return hmac.compare_digest(actual, expected), False
        except (ValueError, TypeError):
            return False, False

    # Upgrade legacy SHA-256 hashes after the next successful sign-in.
    legacy_hash = hashlib.sha256(password.encode("utf-8")).hexdigest()
    valid = hmac.compare_digest(legacy_hash, stored_hash)
    return valid, valid

# ==============================================================================
# 3. SESSION STATE & AUTHENTICATION
# ==============================================================================
if "authenticated" not in st.session_state:
    st.session_state["authenticated"] = False
    st.session_state["user_id"] = None
    st.session_state["reg_no"] = None
    st.session_state["full_name"] = None
    st.session_state["role"] = None
    st.session_state["last_active"] = datetime.now().timestamp()
if "login_attempts" not in st.session_state:
    st.session_state["login_attempts"] = 0
if "login_locked_until" not in st.session_state:
    st.session_state["login_locked_until"] = 0

if st.session_state.get("authenticated"):
    last_active = st.session_state.get("last_active", 0)
    if datetime.now().timestamp() - last_active > 60 * 60:
        st.session_state["authenticated"] = False
        st.session_state["user_id"] = None
        st.session_state["reg_no"] = None
        st.session_state["full_name"] = None
        st.session_state["role"] = None
        st.warning("You were signed out after one hour without activity. Please sign in again.")
    else:
        st.session_state["last_active"] = datetime.now().timestamp()

# Discard incomplete browser state instead of allowing a stale/invalid session
# to reach the authenticated pages without its required identity fields.
if st.session_state.get("authenticated") and not all(
    st.session_state.get(key) for key in ("user_id", "reg_no", "full_name", "role")
):
    st.session_state["authenticated"] = False
    st.session_state["user_id"] = None
    st.session_state["reg_no"] = None
    st.session_state["full_name"] = None
    st.session_state["role"] = None
    st.session_state["last_active"] = datetime.now().timestamp()

def logout():
    st.session_state["authenticated"] = False
    st.session_state["user_id"] = None
    st.session_state["reg_no"] = None
    st.session_state["full_name"] = None
    st.session_state["role"] = None
    st.session_state["last_active"] = datetime.now().timestamp()
    st.rerun()

# ==============================================================================
# 4. LOGIN & REGISTRATION GATEWAY
# ==============================================================================
if not st.session_state["authenticated"]:
    st.markdown("### 🟢 UET HUB · CLASS PILOT")
    st.title("Your class, in sync.")
    st.markdown("A simple class space for the timetable, attendance, updates, assignments, quizzes, and study materials. Official course registration remains in the university LMS.")
    st.info("Use a password made only for UET Hub. Your LMS password is not used here.")

    auth_tab1, auth_tab2 = st.tabs(["🔑 Login", "📝 Create Account"])

    with auth_tab1:
        st.subheader("Sign In to Your Account")
        with st.form("login_form"):
            login_reg = st.text_input("Registration Number (e.g. 2026-DS-308)").strip().upper()
            login_pwd = st.text_input("Password", type="password")
            submit_login = st.form_submit_button("Sign In")

            if submit_login:
                if not login_reg or not login_pwd:
                    st.error("Please fill in both Registration Number and Password.")
                elif datetime.now().timestamp() < st.session_state["login_locked_until"]:
                    st.error("Too many sign-in attempts. Wait 10 minutes before trying again.")
                else:
                    user_record = execute_query(
                        "SELECT u.id, u.reg_no, r.full_name, r.legacy_role, u.password "
                        "FROM users AS u JOIN department_roster AS r ON r.registration_no = u.reg_no "
                        "WHERE u.reg_no = ?",
                        (login_reg,)
                    )
                    password_valid = False
                    password_needs_upgrade = False
                    if user_record:
                        password_valid, password_needs_upgrade = verify_pass(
                            login_pwd, user_record[0][4]
                        )

                    if user_record and password_valid:
                        if password_needs_upgrade:
                            execute_query(
                                "UPDATE users SET password = ? WHERE id = ?",
                                (hash_pass(login_pwd), user_record[0][0]),
                                commit=True
                            )
                        if user_record[0][3] not in ("Student", "CR", "GR"):
                            st.error("This class account is not available. Contact your class administrator.")
                            st.stop()
                        execute_query(
                            "UPDATE users SET role = ?, full_name = ? WHERE id = ?",
                            (user_record[0][3], user_record[0][2], user_record[0][0]),
                            commit=True
                        )
                        st.session_state["authenticated"] = True
                        st.session_state["user_id"] = user_record[0][0]
                        st.session_state["reg_no"] = user_record[0][1]
                        st.session_state["full_name"] = user_record[0][2]
                        st.session_state["role"] = user_record[0][3]
                        st.session_state["last_active"] = datetime.now().timestamp()
                        st.session_state["login_attempts"] = 0
                        st.session_state["login_locked_until"] = 0
                        st.success(f"Welcome back, {user_record[0][2]}!")
                        st.rerun()
                    else:
                        st.session_state["login_attempts"] += 1
                        if st.session_state["login_attempts"] >= 8:
                            st.session_state["login_attempts"] = 0
                            st.session_state["login_locked_until"] = datetime.now().timestamp() + 600
                            st.error("Too many sign-in attempts. Wait 10 minutes before trying again.")
                        else:
                            st.error("Invalid registration number or password.")

    with auth_tab2:
        st.subheader("Register New Account")
        with st.form("signup_form"):
            new_reg = st.text_input("Registration Number (as shown on your class roster)", max_chars=20).strip().upper()
            new_name = st.text_input("Full Name").strip()
            st.caption("Your name and representative role must match the class roster already saved in Supabase.")
            new_pwd = st.text_input("New UET Hub password (12 characters minimum)", type="password", max_chars=128)
            new_pwd_confirm = st.text_input("Confirm UET Hub password", type="password", max_chars=128)
            submit_signup = st.form_submit_button("Complete Registration")

            if submit_signup:
                if not new_reg or not new_name or not new_pwd:
                    st.error("All fields are mandatory.")
                elif len(new_name) > 120:
                    st.error("The name is too long. Check it against the class roster.")
                elif len(new_pwd) < 12:
                    st.error("Choose a UET Hub password with at least 12 characters.")
                elif new_pwd != new_pwd_confirm:
                    st.error("Passwords do not match.")
                else:
                    try:
                        roster_match = execute_query(
                            "SELECT registration_no, full_name, legacy_role FROM department_roster WHERE registration_no = ?",
                            (new_reg,)
                        )
                        if not roster_match or roster_match[0][1].strip().casefold() != new_name.casefold():
                            st.error("We could not match both details to the saved class roster. Check the spelling or contact your CR/GR.")
                            st.stop()

                        assigned_role = roster_match[0][2]
                        if assigned_role not in ("Student", "CR", "GR"):
                            st.error("The saved roster has an unsupported class role. Ask the class administrator to correct it.")
                            st.stop()
                        execute_query(
                            "INSERT INTO users (reg_no, full_name, password, role) VALUES (?, ?, ?, ?)",
                            (new_reg, roster_match[0][1], hash_pass(new_pwd), assigned_role),
                            commit=True
                        )
                        st.success(f"Your class account is ready as {assigned_role}. Sign in with your registration number and UET Hub password.")
                    except psycopg2.IntegrityError:
                        st.error("An account with this registration number already exists.")

    st.stop()

# ==============================================================================
# 5. AUTHENTICATED USER SIDEBAR
# ==============================================================================
st.sidebar.markdown(f"### 👤 {st.session_state['full_name']}")
st.sidebar.caption(f"**Reg No:** {st.session_state['reg_no']} | **Role:** {st.session_state['role']}")
st.sidebar.caption("UET Hub class pilot · course registration stays in the LMS")

if st.sidebar.button("🚪 Logout"):
    logout()

is_cr_gr = st.session_state["role"] in ["CR", "GR"]

# Navigation Tabs
nav_tabs = ["🏠 Class Overview", "📅 Timetable", "📌 Events & Quizzes", "📍 Mark Attendance", "📊 Attendance Summary", "📚 Study Materials"]
if is_cr_gr:
    nav_tabs.append("🛠️ CR/GR Control Room")

active_tab = st.sidebar.radio("Navigation", nav_tabs)

# ==============================================================================
# CLASS OVERVIEW
# ==============================================================================
if active_tab == "🏠 Class Overview":
    st.markdown("### UET HUB · CLASS PILOT")
    first_name = (st.session_state.get("full_name") or "Student").strip().split()
    st.title(f"Welcome, {first_name[0] if first_name else 'Student'}.")
    st.caption("Your class schedule, attendance, and next deadlines at a glance.")
    attendance_totals = execute_query(
        "SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'Present') "
        "FROM attendance WHERE student_id = ?",
        (st.session_state["user_id"],)
    )
    upcoming_events = execute_query(
        "SELECT category, course, deadline, details FROM academic_events "
        "WHERE deadline >= ? ORDER BY deadline ASC LIMIT 5",
        (datetime.now(PAKISTAN_TIME).date(),)
    )
    class_sessions = attendance_totals[0] if attendance_totals else (0, 0)
    total_marks, present_marks = class_sessions
    attendance_rate = round((present_marks / total_marks) * 100) if total_marks else 0
    metric_cols = st.columns(3)
    metric_cols[0].metric("Attendance", f"{attendance_rate}%", f"{present_marks} of {total_marks} marked present")
    metric_cols[1].metric("Upcoming class tasks", len(upcoming_events), "Assignments, quizzes, and notices")
    metric_cols[2].metric("Class subjects", len(SEMESTER_SUBJECTS), "Timetable and study material")
    st.subheader("Coming up")
    if upcoming_events:
        for category, course, deadline, details in upcoming_events:
            with st.container(border=True):
                event_cols = st.columns([1, 3, 1])
                event_cols[0].markdown(f"**{category}**")
                event_cols[1].markdown(f"**{course}**  \n{details or 'Class update'}")
                event_cols[2].caption(str(deadline))
    else:
        st.success("You are all caught up. New class deadlines will appear here.")
    st.caption("UET Hub is a PF class project pilot; your university LMS remains the official place for course registration.")

# ==============================================================================
# TAB 1: TIMETABLE (CHRONOLOGICAL DISPLAY)
# ==============================================================================
if active_tab == "📅 Timetable":
    st.title("📅 Class Timetable")
    days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
    selected_day = st.selectbox("Select Day", days)

    schedule = execute_query(
        "SELECT course, timing, room, instructor FROM timetable WHERE day = ? ORDER BY slot_order ASC",
        (selected_day,)
    )

    if schedule:
        show_table(schedule, ["Course", "Timing", "Room", "Instructor"])
    else:
        if selected_day == "Thursday":
            st.info("Thursday is an official reserved day / off.")
        else:
            st.info(f"No scheduled classes found for {selected_day}.")

# ==============================================================================
# TAB 2: EVENTS & QUIZZES
# ==============================================================================
elif active_tab == "📌 Events & Quizzes":
    st.title("📌 Academic Deadlines & Notices")

    events = execute_query(
        "SELECT category, course, deadline, details FROM academic_events ORDER BY deadline ASC"
    )

    if events:
        show_table(events, ["Category", "Course", "Deadline", "Details"])
    else:
        st.info("No upcoming deadlines or pending academic tasks posted.")

# ==============================================================================
# TAB 3: STUDENT PIN-CODE ATTENDANCE SUBMISSION
# ==============================================================================
elif active_tab == "📍 Mark Attendance":
    st.title("📍 Submit Class Attendance")
    st.markdown("Enter the 4-digit PIN code shared by your CR/GR during class.")

    active_sess = execute_query(
        "SELECT id, course, passcode, expires_at FROM attendance_sessions WHERE is_active = TRUE ORDER BY id DESC LIMIT 1"
    )

    if not active_sess:
        st.info("No attendance session is currently open. Please wait for your CR/GR to announce one.")
    else:
        s_id, s_course, s_pin, s_expires = active_sess[0]

        if datetime.now(s_expires.tzinfo) > s_expires:
            st.warning(f"The attendance session for **{s_course}** has expired.")
            execute_query("UPDATE attendance_sessions SET is_active = FALSE WHERE id = ?", (s_id,), commit=True)
        else:
            st.write(f"### Active Session: **{s_course}**")
            entered_pin = st.text_input("Enter 4-Digit Passcode", max_chars=4, key="pin_submission_box")
            attempt_key = f"pin_attempts:{s_id}"
            if attempt_key not in st.session_state:
                st.session_state[attempt_key] = 0

            if st.button("Submit My Attendance"):
                today_str = datetime.now(PAKISTAN_TIME).date().isoformat()

                if st.session_state[attempt_key] >= 5:
                    st.error("This browser session has used all five PIN attempts. Ask your CR/GR to confirm your attendance.")
                elif not hmac.compare_digest(entered_pin.strip().encode("utf-8"), s_pin.encode("utf-8")):
                    st.session_state[attempt_key] += 1
                    remaining = 5 - st.session_state[attempt_key]
                    st.error("Incorrect PIN. This session will lock after five incorrect tries." if remaining else "Incorrect PIN. This browser session is now locked for this attendance PIN.")
                else:
                    already_marked = execute_query(
                        "SELECT id FROM attendance WHERE student_id = ? AND course = ? AND date = ?",
                        (st.session_state["user_id"], s_course, today_str)
                    )
                    if already_marked:
                        st.warning(f"You have already submitted attendance for {s_course} today.")
                    else:
                        execute_query(
                            "INSERT INTO attendance (student_id, course, date, status) VALUES (?, ?, ?, 'Present')",
                            (st.session_state["user_id"], s_course, today_str),
                            commit=True
                        )
                        st.session_state[attempt_key] = 0
                        st.success(f"Attendance recorded as **Present** for {s_course}!")
                        st.balloons()

# ==============================================================================
# TAB 4: ATTENDANCE SUMMARY & 75% WARNING
# ==============================================================================
elif active_tab == "📊 Attendance Summary":
    st.title("📊 Personal Attendance Ledger")

    user_att = execute_query(
        "SELECT course, status FROM attendance WHERE student_id = ?",
        (st.session_state["user_id"],)
    )

    if not user_att:
        st.info("No attendance records found under your account.")
    else:
        summary = []
        for course in SEMESTER_SUBJECTS:
            course_marks = [mark for mark in user_att if mark[0] == course]
            total = len(course_marks)
            if total == 0:
                continue

            present = sum(1 for mark in course_marks if mark[1] == "Present")
            percent = round(present / total * 100, 1)
            needed = max(0, total * 3 - present * 4)  # classes needed to reach 75%
            below_75 = present * 4 < total * 3
            summary.append({
                "Course": course,
                "Classes": total,
                "Present": present,
                "Attendance": f"{percent}%",
                "Status": "Low" if below_75 else "Good",
                "Classes Needed for 75%": needed,
            })

        if summary:
            st.dataframe(summary, use_container_width=True, hide_index=True)
            for row in summary:
                if row["Status"] == "Low":
                    st.warning(
                        f"{row['Course']}: attend the next {row['Classes Needed for 75%']} "
                        "classes to reach 75%."
                    )
        else:
            st.info("No classes recorded yet for the defined semester subjects.")

# ==============================================================================
# TAB 5: STUDY RESOURCES
# ==============================================================================
elif active_tab == "📚 Study Materials":
    st.title("📚 Study Resources & Past Papers")

    filter_subj = st.selectbox("Filter by Subject", ["All Subjects"] + SEMESTER_SUBJECTS)

    if filter_subj == "All Subjects":
        resources = execute_query(
            "SELECT subject, title, doc_type, resource_url, uploaded_by FROM study_resources ORDER BY id DESC"
        )
    else:
        resources = execute_query(
            "SELECT subject, title, doc_type, resource_url, uploaded_by FROM study_resources WHERE subject = ? ORDER BY id DESC",
            (filter_subj,)
        )

    if resources:
        for r in resources:
            with st.container():
                st.markdown(f"#### 📄 {r[1]} (`{r[2]}`)")
                st.caption(f"Subject: **{r[0]}** | Contributed by: **{r[4]}**")
                st.link_button("🔗 Open File / Resource Link", r[3])
                st.divider()
    else:
        st.info("No study resources uploaded yet for this selection.")

# ==============================================================================
# TAB 7: CR / GR CONTROL ROOM (ADMIN ONLY)
# ==============================================================================
elif active_tab == "🛠️ CR/GR Control Room" and is_cr_gr:
    st.title("🛠️ Representative Control Room")

    attendance_tab, summary_tab, notices_tab, resources_tab, timetable_tab = st.tabs([
        "📡 Attendance Session",
        "📊 Whole-Class Summary",
        "📢 Post Academic Notice",
        "📚 Upload Resource",
        "📅 Manage Timetable"
    ])

    # Sub-Tab 1: Passcode Session Generator
    with attendance_tab:
        st.subheader("Start Live Attendance Session")
        sess_subj = st.selectbox("Select Course", SEMESTER_SUBJECTS, key="cr_active_subj")
        duration = st.slider("Session Validity (Minutes)", min_value=1, max_value=15, value=5)

        if st.button("🚀 Generate PIN & Open Session"):
            generated_pin = f"{secrets.randbelow(10_000):04d}"
            expires_at = datetime.now(timezone.utc) + timedelta(minutes=duration)

            execute_query(
                "UPDATE attendance_sessions SET is_active = FALSE WHERE is_active = TRUE",
                commit=True
            )

            execute_query(
                "INSERT INTO attendance_sessions (course, passcode, expires_at, is_active) VALUES (?, ?, ?, TRUE)",
                (sess_subj, generated_pin, expires_at),
                commit=True
            )
            st.success(f"Live session created for **{sess_subj}**!")
            st.metric(label="Class PIN Code", value=generated_pin)
            st.info(f"Announce this PIN code to the class. It will automatically expire in {duration} minutes.")

    # Class Summary: CR/GR can see each roster member, including classmates
    # who have not created a UET Hub account yet.
    with summary_tab:
        st.subheader("Whole-Class Attendance Summary")
        st.caption("Private to CR/GR. This includes the class roster loaded from Supabase; unregistered classmates appear with zero recorded marks.")
        summary_subject = st.selectbox("Filter by subject", ["All Subjects"] + SEMESTER_SUBJECTS, key="class_summary_subject")
        if summary_subject == "All Subjects":
            class_records = execute_query("""
                SELECT r.registration_no, r.full_name,
                    COUNT(a.id) FILTER (WHERE a.status = 'Present')::integer,
                    COUNT(a.id) FILTER (WHERE a.status = 'Absent')::integer,
                    COUNT(a.id) FILTER (WHERE a.status = 'Leave')::integer,
                    COUNT(a.id)::integer
                FROM department_roster AS r
                LEFT JOIN users AS u ON u.reg_no = r.registration_no
                LEFT JOIN attendance AS a ON a.student_id = u.id
                GROUP BY r.registration_no, r.full_name
                ORDER BY r.registration_no
            """)
        else:
            class_records = execute_query("""
                SELECT r.registration_no, r.full_name,
                    COUNT(a.id) FILTER (WHERE a.status = 'Present')::integer,
                    COUNT(a.id) FILTER (WHERE a.status = 'Absent')::integer,
                    COUNT(a.id) FILTER (WHERE a.status = 'Leave')::integer,
                    COUNT(a.id)::integer
                FROM department_roster AS r
                LEFT JOIN users AS u ON u.reg_no = r.registration_no
                LEFT JOIN attendance AS a ON a.student_id = u.id AND a.course = ?
                GROUP BY r.registration_no, r.full_name
                ORDER BY r.registration_no
            """, (summary_subject,))

        if class_records:
            class_rows = []
            for record in class_records:
                reg_no, name, present, absent, excused, total = record
                percent = round(present / total * 100, 1) if total else 0.0
                class_rows.append({
                    "Registration Number": reg_no,
                    "Student": name,
                    "Present": present,
                    "Absent": absent,
                    "Excused": excused,
                    "Total Marked": total,
                    "Attendance %": percent,
                })

            present_total = sum(row["Present"] for row in class_rows)
            absent_total = sum(row["Absent"] for row in class_rows)
            excused_total = sum(row["Excused"] for row in class_rows)
            avg_rate = round(sum(row["Attendance %"] for row in class_rows) / len(class_rows), 1)
            stats = st.columns(4)
            stats[0].metric("Class roster", len(class_rows))
            stats[1].metric("Average attendance", f"{avg_rate}%")
            stats[2].metric("Present marks", present_total)
            stats[3].metric("Absent marks", absent_total, f"{excused_total} excused")

            st.dataframe(class_rows, use_container_width=True, hide_index=True)
            csv_file = io.StringIO()
            writer = csv.DictWriter(csv_file, fieldnames=class_rows[0].keys())
            writer.writeheader()
            writer.writerows(class_rows)
            st.download_button(
                "Download class summary CSV",
                data=csv_file.getvalue().encode("utf-8"),
                file_name="UET_Hub_Class_Attendance_Summary.csv",
                mime="text/csv",
            )
        else:
            st.info("The class roster has not been loaded yet. Check the Supabase connection.")

    # Add Events / Deadlines
    with notices_tab:
        st.subheader("Post Assignment / Quiz Deadline")
        with st.form("add_event_form"):
            ev_cat = st.selectbox("Category", ["Assignment", "Quiz", "Lab Task", "Announcement"])
            ev_subj = st.selectbox("Subject", SEMESTER_SUBJECTS)
            ev_date = st.date_input("Deadline Date")
            ev_desc = st.text_area("Details / Instructions")
            post_ev = st.form_submit_button("Publish Announcement")

            if post_ev:
                execute_query(
                    "INSERT INTO academic_events (category, course, deadline, details) VALUES (?, ?, ?, ?)",
                    (ev_cat, ev_subj, str(ev_date), ev_desc),
                    commit=True
                )
                st.success("Academic deadline published successfully!")

    # Share or remove study links
    with resources_tab:
        st.subheader("Share Slides, Handouts & Past Papers")
        with st.form("add_res_form"):
            res_subj = st.selectbox("Subject", SEMESTER_SUBJECTS, key="res_subj_post")
            res_title = st.text_input("Document Title (e.g. AICT Week 2 Slides)")
            res_type = st.selectbox("Document Type", ["Lecture Slide", "Lab Manual", "Past Paper", "Book/Notes"])
            res_url = st.text_input("Google Drive / Resource Link", placeholder="https://drive.google.com/file/d/...")
            post_res = st.form_submit_button("Publish Resource")

            if post_res:
                parsed_resource_url = urlparse(res_url.strip())
                if not res_title.strip() or len(res_title.strip()) > 160 or parsed_resource_url.scheme != "https" or not parsed_resource_url.netloc:
                    st.error("Enter a title and a complete secure link beginning with https://.")
                else:
                    execute_query(
                        "INSERT INTO study_resources (subject, title, doc_type, resource_url, uploaded_by) VALUES (?, ?, ?, ?, ?)",
                        (res_subj, res_title.strip(), res_type, res_url.strip(), st.session_state["full_name"]),
                        commit=True
                    )
                    st.success(f"Successfully posted '{res_title}' to the class portal!")
                    st.rerun()

        st.divider()
        st.subheader("🗑️ Delete Existing Resource")

        # Fetch all uploaded resources to allow selective deletion
        all_res = execute_query("SELECT id, subject, title, doc_type FROM study_resources ORDER BY id DESC")

        if not all_res:
            st.caption("No resources found in the database to delete.")
        else:
            # Map formatted display strings to database row IDs
            res_options = {
                f"[{r[1]}] {r[2]} ({r[3]})": r[0]
                for r in all_res
            }

            selected_to_delete = st.selectbox(
                "Choose the resource you want to remove:",
                options=list(res_options.keys()),
                key="delete_res_selector"
            )

            if st.button("Delete Selected Resource", type="primary"):
                target_id = res_options[selected_to_delete]
                execute_query("DELETE FROM study_resources WHERE id = ?", (target_id,), commit=True)
                st.success(f"Removed: {selected_to_delete}")
                st.rerun()
    # Add a lecture to the timetable
    with timetable_tab:
        st.subheader("Add Lecture Slot to Timetable")
        with st.form("add_timetable_slot_form"):
            tt_day = st.selectbox("Day of Week", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"])
            tt_order = st.number_input("Slot Order (1 = earliest lecture, 2 = second, etc.)", min_value=1, max_value=10, value=1)
            tt_course = st.selectbox("Course / Subject", SEMESTER_SUBJECTS)
            tt_timing = st.text_input("Timing (e.g. 08:00 AM - 10:00 AM)")
            tt_room = st.text_input("Room / Hall (e.g. CSC-102)")
            tt_instructor = st.text_input("Instructor / Teacher Name")
            submit_slot = st.form_submit_button("Add to Class Timetable")

            if submit_slot:
                if not tt_timing or not tt_room or not tt_instructor:
                    st.error("Please fill in timing, room, and instructor.")
                else:
                    execute_query(
                        "INSERT INTO timetable (day, slot_order, course, timing, room, instructor) VALUES (?, ?, ?, ?, ?, ?)",
                        (tt_day, tt_order, tt_course, tt_timing, tt_room, tt_instructor),
                        commit=True
                    )
                    st.success(f"Added {tt_course} on {tt_day} ({tt_timing}) to the timetable!")
