"use client";

import Link from "next/link";
import { useState } from "react";
import AttendanceInsights from "../dashboard/attendance/attendance-insights";

type View = "Student" | "CR / GR" | "Faculty" | "Admin";
const views: View[] = ["Student", "CR / GR", "Faculty", "Admin"];
const sample = [
  { code: "CSC-101", title: "Discrete Mathematics", month: "2026-09", present: 18, absent: 2, leave: 1 },
  { code: "CSC-101", title: "Discrete Mathematics", month: "2026-10", present: 16, absent: 4, leave: 0 },
  { code: "CSC-102", title: "Programming Fundamentals", month: "2026-09", present: 17, absent: 3, leave: 1 },
  { code: "CSC-102", title: "Programming Fundamentals", month: "2026-10", present: 19, absent: 1, leave: 0 },
  { code: "CSC-100", title: "Applications of ICT", month: "2026-09", present: 14, absent: 6, leave: 1 },
  { code: "CSC-100", title: "Applications of ICT", month: "2026-10", present: 15, absent: 5, leave: 0 },
];

export default function ShowcaseDemo() {
  const [view, setView] = useState<View>("Student");
  const [marked, setMarked] = useState(false);
  const [approved, setApproved] = useState(false);
  const descriptions: Record<View, string> = {
    Student: "Review your personal attendance, schedule and upcoming work.",
    "CR / GR": "Coordinate a sample class session and review subject trends.",
    Faculty: "Review course progress and prepare a sample class session.",
    Admin: "Review class activity and explore the sample approval workflow.",
  };
  return <main className="showcase-shell">
    <header className="showcase-top"><Link className="brand" href="/"><span className="brand-mark"><img src="/brand-mark.svg" alt="" /></span><span className="brand-name">UET<span>HUB</span></span></Link>
      <span className="showcase-badge">Showcase · fictional data</span><Link href="/login">Portal sign in →</Link></header>
    <section className="showcase-hero"><span className="dashboard-section-kicker">PROJECT SHOWCASE</span>
      <h1>One class, connected.</h1>
      <p>Explore the UET Hub classroom workflow through an interactive demonstration. All names and numbers here are fictional.</p>
    </section>
    <nav className="showcase-tabs" aria-label="Demo views">{views.map(item => <button key={item} type="button" aria-pressed={view === item} onClick={() => setView(item)}>{item}</button>)}</nav>
    <section className="showcase-view"><span className="dashboard-section-kicker">DEMO VIEW</span>
      <h2>{view} workspace</h2><p>{descriptions[view]}</p>
      <div className="showcase-cards">
        {view === "Student" ? <>
          <article><span>Today’s timetable</span><strong>Programming Fundamentals</strong><p>08:00 – 10:00 · CSC-102</p></article>
          <article><span>Upcoming work</span><strong>Practice assignment</strong><p>Due Friday · Sample classwork</p></article>
          <article><span>Study materials</span><strong>Discrete Mathematics</strong><p>Week 4 · Functions</p></article>
        </> : view === "Admin" ? <>
          <article><span>Sample request</span><strong>Demo Student · DEMO-003</strong><p>{approved ? "Approved in this demo." : "Awaiting review."}</p>
            <button type="button" onClick={() => setApproved(!approved)}>{approved ? "Reset demo" : "Approve in demo"}</button></article>
          <article><span>Class setup</span><strong>DS · Fall</strong><p>Sample course sections and staff assignments</p></article>
        </> : <>
          <article><span>Sample session</span><strong>Demo Student · DEMO-001</strong><p>{marked ? "Present in this demo." : "Ready for a sample mark."}</p>
            <button type="button" onClick={() => setMarked(!marked)}>{marked ? "Reset demo" : "Mark present in demo"}</button></article>
          <article><span>Course materials</span><strong>Programming Fundamentals</strong><p>Share a lecture or class announcement in the live portal.</p></article>
        </>}
      </div>
    </section>
    <AttendanceInsights points={sample} scope="Fictional example · September–October" />
    <p className="showcase-footnote">Demo interactions stay in this page and do not change live records. Refresh to reset.</p>
  </main>;
}
