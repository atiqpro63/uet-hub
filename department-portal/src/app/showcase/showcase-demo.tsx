"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import AttendanceInsights from "../dashboard/attendance/attendance-insights";

type Role = "Student" | "CR / GR" | "Faculty" | "Admin";
type Page = "Overview" | "Attendance" | "Timetable" | "Courses" | "Updates" | "Classwork" | "People & access";
type Mark = "Present" | "Absent" | "Leave";
const roles: Role[] = ["Student", "CR / GR", "Faculty", "Admin"];
const basePages: Page[] = ["Overview", "Attendance", "Timetable", "Courses", "Updates", "Classwork"];
const courses = [
  ["CSC-101", "Discrete Mathematics", "Dr. Rida Zaheer"],
  ["CSC-102", "Programming Fundamentals", "Ms. Kalsoom Fatima"],
  ["CSC-102L", "Programming Fundamentals Lab", "Ms. Kalsoom Fatima"],
  ["CSC-100", "Applications of Information & Communication Technologies", "Mr. Sheroz Ali"],
  ["CSC-100L", "Applications of ICT Lab", "Mr. Sheroz Ali"],
  ["MA-123", "Calculus I", "Dr. Ilyas Ali"],
  ["PHY-111", "Applied Physics", "Mr. Naveed Rasheed"],
  ["PHY-111L", "Applied Physics Lab", "Visiting"],
] as const;
const personalMarks = [
  { code: "CSC-101", title: "Discrete Mathematics", month: "2026-09", present: 17, absent: 3, leave: 1 },
  { code: "CSC-101", title: "Discrete Mathematics", month: "2026-10", present: 18, absent: 2, leave: 0 },
  { code: "CSC-102", title: "Programming Fundamentals", month: "2026-09", present: 16, absent: 4, leave: 0 },
  { code: "CSC-102", title: "Programming Fundamentals", month: "2026-10", present: 18, absent: 2, leave: 1 },
  { code: "CSC-100", title: "Applications of ICT", month: "2026-09", present: 12, absent: 8, leave: 0 },
  { code: "CSC-100", title: "Applications of ICT", month: "2026-10", present: 13, absent: 7, leave: 1 },
  { code: "MA-123", title: "Calculus I", month: "2026-09", present: 19, absent: 1, leave: 0 },
  { code: "MA-123", title: "Calculus I", month: "2026-10", present: 18, absent: 2, leave: 0 },
];
const personalMarks = [
  { code: "CSC-101", title: "Discrete Mathematics", month: "2026-09", present: 17, absent: 3, leave: 1 },
  { code: "CSC-101", title: "Discrete Mathematics", month: "2026-10", present: 18, absent: 2, leave: 0 },
  { code: "CSC-102", title: "Programming Fundamentals", month: "2026-09", present: 16, absent: 4, leave: 0 },
  { code: "CSC-102", title: "Programming Fundamentals", month: "2026-10", present: 18, absent: 2, leave: 1 },
  { code: "CSC-100", title: "Applications of ICT", month: "2026-09", present: 12, absent: 8, leave: 0 },
  { code: "CSC-100", title: "Applications of ICT", month: "2026-10", present: 13, absent: 7, leave: 1 },
  { code: "MA-123", title: "Calculus I", month: "2026-09", present: 19, absent: 1, leave: 0 },
  { code: "MA-123", title: "Calculus I", month: "2026-10", present: 18, absent: 2, leave: 0 },
];
const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const schedule: Record<string, Array<[string, string, string, string]>> = {
  Monday: [["08:00–10:00","Discrete Mathematical Structures","CMPE-251","Dr. Rida Zaheer"],["11:00–12:00","Basic Mathematics","MA-011","Ms. Aqsa Qamar"],["13:00–14:00","Applications of ICT","CSC-100","Mr. Sheroz Ali"],["14:00–16:00","Calculus I","MA-123","Dr. Ilyas Ali"]],
  Tuesday: [["08:00–10:00","Programming Fundamentals","CSC-102","Ms. Kalsoom"],["10:00–11:00","Applications of ICT","CSC-100","Mr. Sheroz Ali"],["11:00–12:00","Applied Physics","PHY-111","Mr. Naveed"],["13:00–16:00","Applications of ICT Lab","CSC-100L","Mr. Sheroz Ali"]],
  Wednesday: [["09:00–10:00","Calculus I","MA-123","Dr. Ilyas Ali"],["10:00–11:00","Discrete Mathematical Structures","CMPE-251","Dr. Rida"],["11:00–12:00","Applied Physics","PHY-111","Mr. Naveed"],["13:00–16:00","Applied Physics Lab","PHY-111L","Visiting"]],
  Thursday: [],
  Friday: [["08:00–11:00","Programming Fundamentals Lab","CSC-102L","Ms. Kalsoom"],["11:00–12:00","Programming Fundamentals","CSC-102","Ms. Kalsoom"],["14:00–16:00","Basic Mathematics","MA-011","Ms. Aqsa"]],
};
const roster = [
  { name: "Demo Student One", roll: "DEMO-001" },
  { name: "Demo Student Two", roll: "DEMO-002" },
  { name: "Demo Student Three", roll: "DEMO-003" },
  { name: "Demo Student Four", roll: "DEMO-004" },
];
const marks = [
  { code: "CSC-101", title: "Discrete Mathematics", month: "2026-09", present: 18, absent: 2, leave: 1 },
  { code: "CSC-101", title: "Discrete Mathematics", month: "2026-10", present: 16, absent: 4, leave: 0 },
  { code: "CSC-102", title: "Programming Fundamentals", month: "2026-09", present: 17, absent: 3, leave: 1 },
  { code: "CSC-102", title: "Programming Fundamentals", month: "2026-10", present: 19, absent: 1, leave: 0 },
  { code: "CSC-100", title: "Applications of ICT", month: "2026-09", present: 14, absent: 6, leave: 1 },
  { code: "CSC-100", title: "Applications of ICT", month: "2026-10", present: 15, absent: 5, leave: 0 },
  { code: "MA-123", title: "Calculus I", month: "2026-09", present: 18, absent: 2, leave: 0 },
  { code: "MA-123", title: "Calculus I", month: "2026-10", present: 19, absent: 1, leave: 0 },
];

export default function ShowcaseDemo() {
  const [role, setRole] = useState<Role>("Student");
  const [page, setPage] = useState<Page>("Overview");
  const [selectedDay, setSelectedDay] = useState("Monday");
  const [selectedSubject, setSelectedSubject] = useState("CSC-101");
  const [month, setMonth] = useState("All months");
  const [query, setQuery] = useState("");
  const [marked, setMarked] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [approved, setApproved] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [previewMessage, setPreviewMessage] = useState("");
  const [previewMessage, setPreviewMessage] = useState("");
  const [savedRoster, setSavedRoster] = useState(false);
  const [attendance, setAttendance] = useState<Record<string, Mark>>({
    "DEMO-001":"Present", "DEMO-002":"Absent", "DEMO-003":"Leave", "DEMO-004":"Present",
  });
  const staff = role !== "Student";
  const pages: Page[] = role === "Admin" ? [...basePages, "People & access"] : basePages;
  const sourceMarks = role === "Student" ? personalMarks : marks;
  const visibleMarks = useMemo(() => sourceMarks.filter(item =>
    (selectedSubject === "all" || item.code === selectedSubject)
    && (month === "All months" || item.month === month)
  ), [sourceMarks, selectedSubject, month]);
  const visibleResources = [
    ["DM","Week 4 · Functions and relations","Lecture slides · PPTX"],
    ["DM","Week 5 · Sequences and proofs","Study notes · PDF"],
    ["PF","Week 6 · Functions and loops","Practice sheet · PDF"],
    ["AICT","Week 3 · Digital collaboration","Lecture slides · PPTX"],
    ["CAL","Week 5 · Limits and continuity","Worked examples · PDF"],
    ["PHY","Week 4 · Motion and forces","Lecture slides · PPTX"],
  ].filter(row => row.join(" ").toLowerCase().includes(query.toLowerCase()));
  function go(next: Page) { setPage(next); window.scrollTo({ top: 0, behavior: "smooth" }); }

  return <main className="showcase-app">
    <header className="showcase-top">
      <Link className="brand" href="/"><span className="brand-mark"><img src="/brand-mark.svg" alt="" /></span><span className="brand-name">UET<span>HUB</span></span></Link>
      <span className="showcase-badge">INTERACTIVE SHOWCASE · FICTIONAL RECORDS</span>
      <Link href="/login">Live portal sign in ↗</Link>
    </header>
    <nav className="showcase-rolebar" aria-label="Choose demonstration role"><span>Preview role</span>{roles.map(item =>
      <button type="button" key={item} aria-pressed={role === item} onClick={() => { setRole(item); setPage("Overview"); }}>{item}</button>)}</nav>
    <div className="showcase-identity"><span>Demo account · {role === "Student" ? "DEMO-001" : role}</span><span>DS-26 (Fall)</span><span>Fictional sample data</span></div>
    <nav className="showcase-nav" aria-label="Demo page navigation">{pages.map(item =>
      <button type="button" key={item} className={page === item ? "active" : ""} aria-current={page === item ? "page" : undefined} onClick={() => go(item)}>{item}</button>)}</nav>
    <div className="showcase-content">
      {page === "Overview" && <section className="showcase-hero">
        <div><span className="dashboard-section-kicker">YOUR DS CLASS PORTAL · DEMO MODE</span>
          <h1>Good to see you, <em>{role === "Student" ? "Demo Student" : role}.</em></h1>
          <p>Attendance, timetable, learning materials and class updates gathered in one class workspace.</p>
          <div className="showcase-hero-actions"><button onClick={() => go("Attendance")}>Explore attendance →</button><button onClick={() => go("Updates")}>Browse resources →</button></div>
        </div><img className="showcase-emblem" src="/brand-mark.svg" alt="UET Hub emblem" />
      </section>}
      {page === "Overview" && <div className="showcase-overview-grid">
        <section className="showcase-box"><div className="showcase-box-heading"><div><span className="dashboard-section-kicker">DAILY SCHEDULE</span><h2>Today’s classes</h2></div><button onClick={() => go("Timetable")}>Full timetable →</button></div>
          {(schedule.Monday ?? []).slice(0,3).map(row => <div className="showcase-list-row" key={row[2]}><b>{row[0]}</b><div><strong>{row[1]}</strong><small>{row[2]} · {row[3]}</small></div></div>)}
        </section>
        <section className="showcase-box"><div className="showcase-box-heading"><div><span className="dashboard-section-kicker">YOUR CLASSWORK</span><h2>Next deadline</h2></div><button onClick={() => go("Classwork")}>View classwork →</button></div>
          <article className="showcase-mini-card"><span>ASSIGNMENT · CSC-102</span><strong>Functions practice</strong><small>Due Friday · Sample task</small></article>
          <article className="showcase-mini-card"><span>ANNOUNCEMENT · DS CLASS</span><strong>Week 6 materials are ready</strong><small>Posted today · Sample notice</small></article>
        </section>
      </div>}
      {page === "Attendance" && <section className="showcase-section">
        <div className="showcase-page-heading"><div><span className="dashboard-section-kicker">{staff ? "CLASS ATTENDANCE · DEMO" : "YOUR PERSONAL RECORD · DEMO"}</span><h1>{staff ? "Attendance overview." : "Your attendance."}</h1></div><p>All names and figures on this page are fictional.</p></div>
        <div className="showcase-controls"><label>Subject<select value={selectedSubject} onChange={e => setSelectedSubject(e.target.value)}><option value="all">All subjects</option>{courses.map(c=><option value={c[0]} key={c[0]}>{c[0]} · {c[1]}</option>)}</select></label>
          <label>Month<select value={month} onChange={e=>setMonth(e.target.value)}><option>All months</option><option value="2026-09">September 2026</option><option value="2026-10">October 2026</option></select></label></div>
        <AttendanceInsights scope={role === "Student" ? "Demo student · fictional personal record" : "Fictional whole-class sample"} points={visibleMarks} />
        {role === "Student" && visibleMarks.length > 0 && visibleMarks.reduce((sum, item) => sum + item.present, 0) / Math.max(1, visibleMarks.reduce((sum, item) => sum + item.present + item.absent, 0)) < .75 && <p className="notice error-notice" role="status">Demo notice · this sample subject is below 75%. Real student warning examples use the same threshold.</p>}
        {!staff && <section className="showcase-box"><div className="showcase-box-heading"><div><span className="dashboard-section-kicker">RECENT DATES · DEMO</span><h2>Your sample marks</h2></div><span>DEMO-001</span></div>
          <div className="showcase-table-wrap"><table><thead><tr><th>Date</th><th>Subject</th><th>Mark</th></tr></thead><tbody>{visibleMarks.slice(0, 6).map((item,index)=><tr key={item.code+item.month}><td>{index % 2 ? "14" : "07"} {item.month === "2026-09" ? "Sep" : "Oct"} 2026</td><td>{item.code} · {item.title}</td><td className={index===2?"demo-absent":"demo-present"}>{index===2?"Absent":"Present"}</td></tr>)}</tbody></table></div>
        </section>}
        {staff && <section className="showcase-box"><div className="showcase-box-heading"><div><span className="dashboard-section-kicker">CLASS REGISTER · DEMO ONLY</span><h2>Student records</h2></div><span>Four sample students</span></div>
          <div className="showcase-table-wrap"><table><thead><tr><th>Student</th><th>Roll number</th><th>Demo mark</th></tr></thead><tbody>{roster.map(student=><tr key={student.roll}><td>{student.name}</td><td>{student.roll}</td><td><select aria-label={`Demo attendance for ${student.roll}`} value={attendance[student.roll]} onChange={event=>{setAttendance({...attendance,[student.roll]:event.target.value as Mark});setSavedRoster(false);}}><option>Present</option><option>Absent</option><option>Leave</option></select></td></tr>)}</tbody></table></div>
          <button className="showcase-primary-action" onClick={()=>setSavedRoster(true)}>Save sample register</button>{savedRoster && <p className="notice success-notice" role="status">Sample register saved in the current demo page only.</p>}
        </section>}
        {staff && <section className="showcase-box"><div className="showcase-box-heading"><div><span className="dashboard-section-kicker">LIVE SESSION · SIMULATED</span><h2>{sessionOpen ? "Session open · Demo code 4821" : "Attendance session"}</h2></div><button onClick={()=>setSessionOpen(!sessionOpen)}>{sessionOpen ? "Close demo session" : "Open demo session"}</button></div>
          <p>Opening or closing this sample session has no effect on live UET Hub attendance.</p></section>}
        {!staff && <section className="showcase-box"><div className="showcase-box-heading"><div><span className="dashboard-section-kicker">LIVE CLASS · SIMULATED</span><h2>Mark your demo attendance</h2></div><span>Sample code · 4821</span></div>
          <button className="showcase-primary-action" onClick={()=>setMarked(!marked)}>{marked ? "Demo attendance marked present ✓" : "Mark me present in demo →"}</button>
          <p>This demonstration button does not send anything to the live portal.</p></section>}
      </section>}
      {page === "Timetable" && <section className="showcase-section"><div className="showcase-page-heading"><div><span className="dashboard-section-kicker">WEEKLY PLAN</span><h1>Your timetable.</h1></div><p>Sample DS-26 schedule</p></div>
        <div className="showcase-day-tabs">{weekdays.map(day=><button type="button" className={selectedDay===day?"active":""} key={day} onClick={()=>setSelectedDay(day)}>{day}<span>{schedule[day].length}</span></button>)}</div>
        {schedule[selectedDay].length ? <div className="showcase-table-wrap"><table><thead><tr><th>Time</th><th>Course</th><th>Room</th><th>Instructor</th></tr></thead><tbody>{schedule[selectedDay].map((row,index)=><tr key={row[0]+index}><td>{row[0]}</td><td>{row[1]}</td><td>{row[2]}</td><td>{row[3]}</td></tr>)}</tbody></table></div>:<div className="showcase-empty">{selectedDay} is shown as a reserved day in this demo.</div>}
      </section>}
      {page === "Courses" && <section className="showcase-section"><div className="showcase-page-heading"><div><span className="dashboard-section-kicker">DS-26 · FALL</span><h1>Course sections.</h1></div><p>Sample courses and instructors</p></div>
        <div className="showcase-courses">{courses.map(c=><article className="showcase-course" key={c[0]}><span>{c[0]} · SECTION A</span><h2>{c[1]}</h2><p>Instructor · {c[2]}</p><button onClick={()=>{setSelectedSubject(c[0]);go("Attendance");}}>View subject attendance →</button></article>)}</div>
      </section>}
      {page === "Updates" && <section className="showcase-section"><div className="showcase-page-heading"><div><span className="dashboard-section-kicker">CLASS BOARD</span><h1>Updates & resources.</h1></div><p>Search sample lecture notes and announcements</p></div>
        <label className="showcase-search">Search by title or subject<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Try “functions” or “DM”" /></label>
        <div className="showcase-resources">{visibleResources.length ? visibleResources.map((r,index)=><article key={r[0]+r[1]}><span>{r[0]} · SAMPLE RESOURCE</span><h2>{r[1]}</h2><p>{r[2]}</p><button onClick={()=>setPreviewMessage("Sample resource preview · fictional PDF")}>Preview sample ↗</button></article>):<p>No sample resources match that search.</p>}</div>
      </section>}
      {page === "Classwork" && <section className="showcase-section"><div className="showcase-page-heading"><div><span className="dashboard-section-kicker">LEARNING SPACE</span><h1>Assignments & quizzes.</h1></div><p>Sample deadlines and progress</p></div>
        <div className="showcase-courses"><article className="showcase-course"><span>ASSIGNMENT · CSC-102</span><h2>Functions practice</h2><p>Due Friday · Practice task</p><button onClick={()=>setSubmitted(!submitted)}>{submitted?"Sample response submitted ✓":"Submit sample response →"}</button><p>{submitted?"Submission state changed in demo only.":"No submission is sent or saved by this demo."}</p></article>
          <article className="showcase-course"><span>QUIZ · CSC-101</span><h2>Relations check-in</h2><p>Closes Sunday · 10 sample questions</p><button onClick={()=>setPreviewMessage("Sample quiz preview · no answers are saved")}>Preview sample quiz →</button></article>
          <article className="showcase-course"><span>PENDING TASK</span><h2>Review week 6 material</h2><p>Course · Programming Fundamentals</p><label><input type="checkbox"/> Mark done in this demo</label></article>
        </div>
      </section>}
      {page === "People & access" && role==="Admin" && <section className="showcase-section"><div className="showcase-page-heading"><div><span className="dashboard-section-kicker">ADMIN WORKSPACE · SIMULATION</span><h1>People & access.</h1></div><p>Sample access requests only</p></div>
        <section className="showcase-box"><div className="showcase-box-heading"><div><span className="dashboard-section-kicker">PENDING REQUESTS</span><h2>Review sample accounts</h2></div><span>Approval stays local to this demo</span></div>
          {roster.slice(1,3).map(student=><div className="showcase-list-row" key={student.roll}><div><strong>{student.name}</strong><small>{student.roll} · Sample DS-26 request</small></div>
            <button onClick={()=>setApproved(prev=>prev.includes(student.roll)?prev.filter(x=>x!==student.roll):[...prev,student.roll])}>{approved.includes(student.roll)?"Approved in demo ✓":"Approve sample"}</button></div>)}
        </section><div className="showcase-courses">{courses.slice(0,4).map(c=><article className="showcase-course" key={c[0]}><span>SECTION A</span><h2>{c[0]} · {c[1]}</h2><p>Sample faculty · {c[2]}</p><button onClick={()=>setPreviewMessage("Course settings are illustrated only and are not saved.")}>Demo course settings</button></article>)}</div>
      </section>}
      {previewMessage && <p className="notice success-notice" role="status">{previewMessage}</p>}
      {previewMessage && <p className="notice success-notice" role="status">{previewMessage}</p>}
      <footer className="showcase-footer"><span>UET HUB · DS CLASS PILOT</span><span>All demo data is fictional. Controls are simulations and never update live records.</span></footer>
    </div>
  </main>;
}
