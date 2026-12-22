"use client";

import { useState } from "react";
import { approveStudentSubjects } from "./actions";

type Student = { id: string; name: string; registration: string };
type Offering = { id: string; code: string; title: string; section: string; cohort: number; term: string };

export default function BulkSubjectRegistration({ students, offerings }: { students: Student[]; offerings: Offering[] }) {
  const [studentId, setStudentId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const student = students.find((entry) => entry.id === studentId);
  const year = student?.registration.match(/^(20\d{2})-DS-\d{3}$/)?.[1];
  const available = year ? offerings.filter((entry) => entry.cohort === Number(year)) : [];
  const allSelected = available.length > 0 && available.every((entry) => selected.includes(entry.id));

  function toggle(id: string) {
    setSelected((previous) => previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]);
  }

  return (
    <article className="course-panel bulk-registration">
      <div className="course-panel-head">
        <div><span className="eyebrow">SUBJECT REGISTRATION</span><h2>Approve multiple subjects.</h2>
          <p>Choose an approved student, then select the subjects to add in one submission.</p></div>
      </div>
      <form action={approveStudentSubjects}>
        <label className="bulk-student-label">Student
          <select name="student_id" value={studentId} onChange={(event) => { setStudentId(event.target.value); setSelected([]); }} required>
            <option value="">Choose a student</option>
            {students.map((entry) => <option value={entry.id} key={entry.id}>{entry.name} · {entry.registration}</option>)}
          </select>
        </label>
        {student && (available.length ? <>
          <div className="bulk-selection-heading">
            <strong>Available subjects</strong>
            <button type="button" className="button button-quiet" onClick={() => setSelected(allSelected ? [] : available.map((entry) => entry.id))}>
              {allSelected ? "Clear all" : "Select all"}
            </button>
          </div>
          <fieldset className="bulk-subject-list">
            <legend className="sr-only">Select subjects</legend>
            {available.map((entry) => <label className="bulk-subject-option" key={entry.id}>
              <input type="checkbox" name="course_offering_id" value={entry.id} checked={selected.includes(entry.id)} onChange={() => toggle(entry.id)} />
              <span><strong>{entry.code} · {entry.title}</strong><small>Section {entry.section} · {entry.term}</small></span>
            </label>)}
          </fieldset>
        </> : <p className="empty-inline">No current DS subjects are configured for this student’s cohort.</p>)}
        <div className="bulk-submit-row">
          <span>{selected.length} subject{selected.length === 1 ? "" : "s"} selected. Existing enrollments are kept.</span>
          <button className="button button-primary" type="submit" disabled={!studentId || !selected.length}>Approve selected subjects →</button>
        </div>
      </form>
    </article>
  );
}
