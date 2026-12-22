"use client";

import { useState } from "react";

type Category = { key: string; title: string; courseCode: string };
type Resource = {
  id: string; title: string; resource_type: string; category: string;
  courseLabel: string; courseCode: string | null; openUrl: string | null;
};

function weekForTitle(title: string): number | null {
  const match = title.match(/\b(?:week|wk)\s*[-:]?\s*(\d{1,2})\b/i)
    ?? title.match(/^(\d{1,2})(?=[\s_.-])/);
  const week = match ? Number(match[1]) : 0;
  return week >= 1 && week <= 53 ? week : null;
}

export default function ResourceBrowser({ categories, resources }: { categories: readonly Category[]; resources: Resource[] }) {
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("all");
  const [week, setWeek] = useState("all");
  const weeks = Array.from(new Set(resources.map((item) => weekForTitle(item.title)).filter((n): n is number => n !== null))).sort((a, b) => a - b);
  const filtered = resources.filter((item) => {
    const category = categories.find((entry) => entry.key === item.category);
    const itemWeek = weekForTitle(item.title);
    const haystack = [item.title, item.courseLabel, item.courseCode, category?.title, category?.key, item.resource_type].join(" ").toLowerCase();
    return (subject === "all" || item.category === subject)
      && (week === "all" || (week === "none" ? itemWeek === null : itemWeek === Number(week)))
      && query.trim().toLowerCase().split(/\s+/).every((word) => haystack.includes(word));
  });

  return (
    <div className="resource-browser">
      <div className="resource-filters">
        <label>Search resources<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Lecture, title or course code" /></label>
        <label>Subject<select value={subject} onChange={(event) => setSubject(event.target.value)}>
          <option value="all">All subjects</option>{categories.map((category) => <option key={category.key} value={category.key}>{category.title}</option>)}
        </select></label>
        <label>Week<select value={week} onChange={(event) => setWeek(event.target.value)}>
          <option value="all">All weeks</option>{weeks.map((n) => <option key={n} value={n}>Week {n}</option>)}<option value="none">Week not specified</option>
        </select></label>
      </div>
      <div className="resource-results-bar">
        <p className="resource-result-count" aria-live="polite">{filtered.length} {filtered.length === 1 ? "resource" : "resources"} found</p>
        {(query || subject !== "all" || week !== "all") && <button type="button" onClick={() => { setQuery(""); setSubject("all"); setWeek("all"); }}>Clear filters</button>}
      </div>
      {!filtered.length && <p className="resource-empty">No resources match these filters. Try another subject or clear the filters.</p>}
      <div className="resource-category-grid">
        {categories.map((category) => {
          const items = filtered.filter((item) => item.category === category.key);
          if (!items.length) return null;
          const groups = new Map<number | null, Resource[]>();
          for (const item of items) {
            const key = weekForTitle(item.title);
            groups.set(key, [...(groups.get(key) ?? []), item]);
          }
          const sorted = Array.from(groups.entries()).sort(([a], [b]) => (a ?? 999) - (b ?? 999));
          return <section className="resource-category" key={category.key} aria-labelledby={`resource-${category.key}`}>
            <div className="resource-category-heading">
              <div><span className="eyebrow">{category.key.replace("-L", " (L)")}{category.courseCode ? ` · ${category.courseCode}` : ""}</span><h3 id={`resource-${category.key}`}>{category.title}</h3></div>
              <span className="resource-count">{items.length}</span>
            </div>
            {sorted.map(([number, entries]) => <div className="resource-week" key={number ?? "none"}>
              <h4>{number === null ? "Week not specified" : `Week ${number}`}</h4>
              {entries.map((item) => <article className="resource-card" key={item.id}>
                <div><span className="eyebrow">{item.resource_type}</span><h4>{item.title}</h4><p>{item.courseLabel}{item.courseCode ? ` · ${item.courseCode}` : ""}</p></div>
                {item.openUrl ? <a href={item.openUrl} target="_blank" rel="noreferrer">Open ↗</a> : <span>Unavailable</span>}
              </article>)}
            </div>)}
          </section>;
        })}
      </div>
    </div>
  );
}
