"use client";

import { useState } from "react";
import { createAnnouncement } from "./actions";
import { StudyMaterialForm } from "./study-material-form";

type Offering = { id: string; label: string; title: string };

export default function PublishWorkspace({ offerings }: { offerings: Offering[] }) {
  const [selected, setSelected] = useState(offerings[0]?.id ?? "");
  const offering = offerings.find(item => item.id === selected);
  return <section id="publish" className="course-panel publish-workspace">
    <div className="course-panel-head"><div><span className="eyebrow">STAFF TOOLS</span><h2>Share with your class</h2>
      <p>Choose a subject to post an update or upload study material.</p></div></div>
    {offerings.length ? <>
      <label className="workspace-select">Subject
        <select value={selected} onChange={event => setSelected(event.target.value)}>
          {offerings.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      {offering && <div className="learning-create-grid" key={offering.id}>
        <form action={createAnnouncement} className="learning-form">
          <input type="hidden" name="course_offering_id" value={offering.id} />
          <h3>Post an important update</h3>
          <label>Title<input name="title" maxLength={160} required /></label>
          <label>Message<textarea name="body" rows={4} maxLength={4000} required /></label>
          <button className="button button-primary" type="submit">Post update →</button>
        </form>
        <StudyMaterialForm offeringId={offering.id} />
      </div>}
    </> : <p className="empty-inline">No subject sections are available.</p>}
  </section>;
}
