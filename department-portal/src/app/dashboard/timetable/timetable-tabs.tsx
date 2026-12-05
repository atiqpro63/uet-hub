"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import styles from "./timetable-tabs.module.css";

type TimetableSlot = {
  id: string;
  day_of_week: number;
  starts_at: string;
  ends_at: string;
  course_name: string;
  course_code: string;
  room: string | null;
  instructor: string;
};

const weekdays = [
  { day: 1, name: "Monday" },
  { day: 2, name: "Tuesday" },
  { day: 3, name: "Wednesday" },
  { day: 4, name: "Thursday" },
  { day: 5, name: "Friday" },
];

export default function TimetableTabs({ slots }: { slots: TimetableSlot[] }) {
  const [selectedDay, setSelectedDay] = useState(1);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selected = weekdays.find((weekday) => weekday.day === selectedDay) ?? weekdays[0];
  const daySlots = slots.filter((slot) => slot.day_of_week === selectedDay);

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % weekdays.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + weekdays.length) % weekdays.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = weekdays.length - 1;
    else return;

    event.preventDefault();
    setSelectedDay(weekdays[nextIndex].day);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div>
      <div className={styles.tabs} role="tablist" aria-label="Choose a weekday" aria-orientation="horizontal">
        {weekdays.map((weekday, index) => {
          const count = slots.filter((slot) => slot.day_of_week === weekday.day).length;
          const isSelected = selectedDay === weekday.day;

          return (
            <button
              key={weekday.day}
              ref={(element) => { tabRefs.current[index] = element; }}
              id={`timetable-tab-${weekday.day}`}
              className={`${styles.tab} ${isSelected ? styles.activeTab : ""}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls="timetable-day-panel"
              aria-label={`${weekday.name}, ${count} ${count === 1 ? "class" : "classes"}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setSelectedDay(weekday.day)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              <span>{weekday.name}</span>
              <span className={styles.count}>{count}</span>
            </button>
          );
        })}
      </div>

      <section
        className={styles.panel}
        id="timetable-day-panel"
        role="tabpanel"
        aria-labelledby={`timetable-tab-${selectedDay}`}
        tabIndex={0}
      >
        <div className={styles.panelHeading}>
          <h2>{selected.name}</h2>
          <span>{daySlots.length} {daySlots.length === 1 ? "class" : "classes"}</span>
        </div>

        {daySlots.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Time</th><th>Course</th><th>Course Code</th><th>Room</th><th>Instructor</th></tr>
              </thead>
              <tbody>
                {daySlots.map((slot) => (
                  <tr key={slot.id}>
                    <td>{slot.starts_at.slice(0, 5)} – {slot.ends_at.slice(0, 5)}</td>
                    <td>{slot.course_name}</td>
                    <td><span className="course-code">{slot.course_code}</span></td>
                    <td>{slot.room && slot.room !== slot.course_code ? slot.room : "—"}</td>
                    <td>{slot.instructor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={styles.dayOff}>
            <span aria-hidden="true">✳</span>
            <h3>{selectedDay === 4 ? "Reserved day / off" : "No classes scheduled"}</h3>
            <p>{selectedDay === 4 ? "Thursday is the official reserved day / off." : `There are no classes listed for ${selected.name}.`}</p>
          </div>
        )}
      </section>
    </div>
  );
}
