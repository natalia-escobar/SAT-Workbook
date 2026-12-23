"use client";

// components/StudentReport.jsx
// The tutor's and admin's page for one student: open assigned work, overall progress,
// then a timeline with one entry per day. Click a lesson for its questions, and a
// question to see it, the student's answer, and the Reviewed checkbox.

import { useState } from "react";
import QuestionCard from "@/components/QuestionCard";
import { ANSWER_FILTERS, FilterGroup } from "@/components/StudentTimeline";
import { setQuestionReviewed } from "@/lib/db";

const RED = "#a62d25";
const GREEN = "#2e6b31";
const QUESTION_FILTERS = [...ANSWER_FILTERS, { id: "unreviewed", label: "Not yet reviewed" }];
const KIND_FILTERS = [
  { id: "all", label: "All" },
  { id: "class", label: "In class" },
  { id: "independent", label: "Independent" },
];
const KIND_LABEL = { class: "In class", independent: "Independent", earlier: "" };

const h2 = { fontSize: 17, fontWeight: 600 };
const card = { background: "#fff", border: "1px solid #e0e0de", borderRadius: 12, overflow: "hidden" };
const small = { display: "block", marginTop: 2, fontSize: 12, color: "#666" };
const name = { display: "block", fontSize: 15, fontWeight: 600, textTransform: "capitalize" };

function toggled(set, key) {
  const next = new Set(set);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/** Gray = done before, black = added here. */
function Bar({ before = 0, added = 0, total }) {
  const first = Math.min(100, (before / total) * 100);
  const second = Math.min(100 - first, (added / total) * 100);
  return (
    <span aria-hidden="true" style={{ flex: 1, minWidth: 60, display: "flex", height: 8, borderRadius: 4, background: "#ececea", overflow: "hidden" }}>
      <span style={{ width: `${first}%`, background: "#aeaeaa" }} />
      <span style={{ width: `${second}%`, background: "#1a1a1a", borderLeft: first && second ? "2px solid #fff" : "none" }} />
    </span>
  );
}

function Tile({ q, late, picked, reviewed, onPick }) {
  const todo = q.answered === false;
  const bad = todo && q.source !== "quiz" ? late : !q.correct;
  const label = q.source === "workbook"
    ? [q.problem, q.type].filter((x) => x != null).join(" ") || "–"
    : q.problem ?? "–";
  let note = null;
  if (reviewed) note = "Reviewed";
  else if (todo) note = q.source === "quiz" ? "Skipped" : late ? "Overdue" : "To do";
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={picked}
      title={q.id}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minWidth: 56,
        minHeight: 48,
        padding: "0 8px",
        border: `1px ${todo ? "dashed" : "solid"} ${picked ? "#1a1a1a" : bad ? "#d98a81" : todo ? "#aeaeaa" : "#dcdcd9"}`,
        borderRadius: 8,
        background: bad && !todo ? "#fbeeec" : "#fff",
        color: bad ? RED : todo ? "#555" : GREEN,
        font: "inherit",
        fontSize: 13,
        fontWeight: 600,
        cursor: "pointer",
      }}
    >
      <span>{label}{todo ? "" : q.correct ? " ✓" : " ✕"}</span>
      {note && <span style={{ fontSize: 11, fontWeight: 400 }}>{note}</span>}
    </button>
  );
}

/** The question tiles for one lesson, and the question that was clicked. */
function Questions({ questions, late = false, reviewedIds, onReviewed }) {
  const [pickedId, setPickedId] = useState(null);
  const q = questions.find((x) => x.id === pickedId);
  const canReview = q && (q.answered !== false || q.source === "quiz");
  return (
    <div style={{ padding: "4px 16px 16px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {questions.map((x) => (
          <Tile
            key={x.id}
            q={x}
            late={late}
            picked={x.id === pickedId}
            reviewed={reviewedIds.has(x.id)}
            onPick={() => setPickedId(x.id === pickedId ? null : x.id)}
          />
        ))}
      </div>
      {q && (
        <div style={{ marginTop: 12, padding: 16, border: "1px solid #e0e0de", borderRadius: 8, background: "#fafaf8" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
            <span style={{ fontSize: 14 }}>
              <strong>
                {q.source === "workbook" ? "Problem" : "Question"} {q.problem ?? "–"}
                {q.source === "workbook" && q.type ? ` · ${q.type}` : ""}
              </strong>
              <span style={{ marginLeft: 10, fontSize: 12, color: "#666" }}>
                {q.id}{q.atLabel ? ` · ${q.atLabel}` : ""}{q.assigned ? " · Assigned" : ""}
              </span>
            </span>
            {canReview && (
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={reviewedIds.has(q.id)}
                  onChange={(e) => onReviewed(q.id, e.target.checked)}
                  style={{ width: 18, height: 18, accentColor: "#1a1a1a" }}
                />
                Reviewed
              </label>
            )}
          </div>
          {q.content ? (
            <QuestionCard key={q.id} question={q.content} selected={q.answer} correct={q.correct} showCorrect />
          ) : (
            <p style={{ fontSize: 13, color: "#666" }}>This question is no longer in the question bank.</p>
          )}
        </div>
      )}
    </div>
  );
}

/** One clickable line, with its questions underneath when open. */
function Row({ first, open, onToggle, children, panel }) {
  return (
    <div style={{ borderTop: first ? "none" : "1px solid #efefed" }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "8px 24px",
          width: "100%",
          minHeight: 60,
          padding: "10px 16px",
          border: "none",
          background: "none",
          color: "inherit",
          font: "inherit",
          textAlign: "left",
          cursor: "pointer",
        }}
      >
        {children}
        <i className="ti ti-chevron-down" style={{ fontSize: 16, color: "#777", transform: open ? "rotate(180deg)" : "none" }} />
      </button>
      {open && panel}
    </div>
  );
}

function OpenWork({ sets, reviewedIds, onReviewed }) {
  const [opened, setOpened] = useState(() => new Set());
  const overdue = sets.filter((s) => s.overdue).reduce((n, s) => n + s.left, 0);
  return (
    <section style={{ marginTop: 28 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <h2 style={h2}>Assigned work</h2>
        {overdue > 0 && (
          <span style={{ padding: "3px 10px", borderRadius: 999, background: "#fbeeec", color: RED, fontSize: 13, fontWeight: 600 }}>
            {overdue} overdue
          </span>
        )}
      </div>
      {sets.length === 0 && <p style={{ fontSize: 14, color: "#666" }}>No open assignments.</p>}
      {sets.length > 0 && (
        <div style={card}>
          {sets.map((s, i) => (
            <Row
              key={s.key}
              first={i === 0}
              open={opened.has(s.key)}
              onToggle={() => setOpened((o) => toggled(o, s.key))}
              panel={<Questions questions={s.questions} late={s.overdue} reviewedIds={reviewedIds} onReviewed={onReviewed} />}
            >
              <span style={{ flex: "1 1 170px" }}>
                <span style={name}>{s.title}</span>
                <span style={small}>
                  <span style={{ textTransform: "capitalize" }}>{s.topic}</span>, assigned {s.assignedLabel}
                </span>
              </span>
              <span style={{ flex: "0 0 170px" }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: s.overdue ? RED : "inherit" }}>
                  {s.overdue ? `${s.left} overdue` : s.dueLabel ? `Due ${s.dueLabel}` : "No due date"}
                </span>
                <span style={small}>{s.overdue ? `Was due ${s.dueLabel}` : `${s.left} left to do`}</span>
              </span>
              <span style={{ flex: "2 1 240px", display: "flex", alignItems: "center", gap: 12 }}>
                <Bar added={s.total - s.left} total={s.total} />
                <span style={{ minWidth: 130, fontSize: 13, color: "#555" }}>{s.total - s.left} of {s.total} answered</span>
              </span>
            </Row>
          ))}
        </div>
      )}
    </section>
  );
}

function OverallCards({ overall }) {
  const lessons = overall.flatMap((t) => t.lessons.map((l) => ({ ...l, topic: t.name })));
  if (lessons.length === 0) return null;
  return (
    <section style={{ marginTop: 32 }}>
      <h2 style={{ ...h2, marginBottom: 12 }}>Overall progress</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
        {lessons.map((l) => (
          <div key={l.key} style={{ ...card, padding: "14px 16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14 }}>
              <strong style={{ textTransform: "capitalize" }}>{l.title}</strong>
              {l.total > 0 && <span>{Math.min(100, Math.round((l.done / l.total) * 100))}%</span>}
            </div>
            <div style={{ margin: "2px 0 10px", fontSize: 12, color: "#666" }}>
              <span style={{ textTransform: "capitalize" }}>{l.topic}</span>, {l.done}{l.total > 0 ? ` of ${l.total}` : ""} done, {l.correct} correct
            </div>
            {l.total > 0 && <div style={{ display: "flex" }}><Bar added={l.done} total={l.total} /></div>}
          </div>
        ))}
      </div>
    </section>
  );
}

function LessonRow({ lesson, first, open, onToggle, reviewedIds, onReviewed }) {
  const missed = lesson.questions.filter((q) => !q.correct);
  const reviewedCount = missed.filter((q) => reviewedIds.has(q.id)).length;
  return (
    <Row
      first={first}
      open={open}
      onToggle={onToggle}
      panel={<Questions questions={lesson.visible} reviewedIds={reviewedIds} onReviewed={onReviewed} />}
    >
      <span style={{ flex: "1 1 170px" }}>
        <span style={name}>{lesson.title}</span>
        <span style={small}>
          <span style={{ textTransform: "capitalize" }}>{lesson.topic}</span>{lesson.assigned ? ", assigned" : ""}
        </span>
        {lesson.notes.map((n) => (
          <span key={n.text} style={{ ...small, fontWeight: 600, color: n.late ? RED : GREEN }}>{n.text}</span>
        ))}
      </span>
      <span style={{ flex: "0 0 82px", fontSize: 12, fontWeight: 600, color: lesson.kind === "class" ? GREEN : "#666" }}>
        {KIND_LABEL[lesson.kind]}
      </span>
      <span style={{ flex: "0 0 110px", fontSize: 14 }}>
        {lesson.questions.length - missed.length} of {lesson.questions.length} correct
      </span>
      <span style={{ flex: "0 0 110px" }}>
        <span style={{ display: "block", fontSize: 14, color: missed.length ? RED : "#666" }}>{missed.length} missed</span>
        {missed.length > 0 && <span style={small}>{reviewedCount} reviewed</span>}
      </span>
      <span style={{ flex: "2 1 240px", display: "flex", alignItems: "center", gap: 12 }}>
        {lesson.total > 0 && <Bar before={lesson.done - lesson.added} added={lesson.added} total={lesson.total} />}
        <span style={{ minWidth: 100, fontSize: 13, color: "#555" }}>
          {lesson.takenLabel
            ? `Taken ${lesson.takenLabel}`
            : lesson.total > 0
              ? `${lesson.done} of ${lesson.total} done`
              : `${lesson.done} done`}
        </span>
      </span>
    </Row>
  );
}

const Key = ({ color, children }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "#666" }}>
    <span style={{ width: 14, height: 8, borderRadius: 2, background: color }} />
    {children}
  </span>
);

export default function StudentReport({ studentId, overall = [], openWork = [], days = [] }) {
  const [kind, setKind] = useState("all");
  const [filter, setFilter] = useState("all");
  const [opened, setOpened] = useState(() => new Set());
  const [saveError, setSaveError] = useState(false);
  const [reviewedIds, setReviewedIds] = useState(() => {
    const ids = new Set();
    for (const d of days) for (const l of d.lessons) for (const q of l.questions) if (q.reviewed) ids.add(q.id);
    for (const s of openWork) for (const q of s.questions) if (q.reviewed) ids.add(q.id);
    return ids;
  });

  const setLocal = (id, value) =>
    setReviewedIds((prev) => {
      const next = new Set(prev);
      if (value) next.add(id);
      else next.delete(id);
      return next;
    });

  const onReviewed = async (id, value) => {
    setSaveError(false);
    setLocal(id, value); // show it right away
    const { error } = await setQuestionReviewed(studentId, id, value);
    if (error) {
      setLocal(id, !value); // put it back if it didn't save
      setSaveError(true);
    }
  };

  const matches = (q) => {
    if (filter === "incorrect") return !q.correct;
    if (filter === "correct") return q.correct;
    if (filter === "unreviewed") return !reviewedIds.has(q.id);
    return true;
  };

  const shown = days
    .map((d) => ({
      ...d,
      lessons: d.lessons
        .filter((l) => kind === "all" || l.kind === kind)
        .map((l) => ({ ...l, visible: l.questions.filter(matches) }))
        .filter((l) => l.visible.length > 0),
    }))
    .filter((d) => d.lessons.length > 0);

  return (
    <>
      <OpenWork sets={openWork} reviewedIds={reviewedIds} onReviewed={onReviewed} />
      <OverallCards overall={overall} />

      <section style={{ marginTop: 32 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 16 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 20px" }}>
            <h2 style={h2}>Timeline</h2>
            <Key color="#1a1a1a">Done that day</Key>
            <Key color="#aeaeaa">Done before</Key>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 20 }}>
            <FilterGroup
              label="Questions"
              options={QUESTION_FILTERS}
              value={filter}
              onChange={(f) => { setFilter(f); setOpened(new Set()); }}
            />
            <FilterGroup label="Work" options={KIND_FILTERS} value={kind} onChange={setKind} />
          </div>
        </div>

        {saveError && (
          <p role="alert" style={{ marginBottom: 12, fontSize: 13, color: RED }}>That Reviewed mark didn&rsquo;t save. Try again.</p>
        )}
        {days.length === 0 && <p style={{ fontSize: 14, color: "#666" }}>No activity yet.</p>}
        {days.length > 0 && shown.length === 0 && <p style={{ fontSize: 14, color: "#666" }}>Nothing matches these filters.</p>}

        {shown.map((day) => (
          <div key={day.key} style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", paddingBottom: 20 }}>
            <div style={{ flex: "0 0 170px", paddingTop: 14 }}>
              <div style={{ fontSize: 15, fontWeight: 600 }}>{day.title}</div>
              {day.classes.map((c) => <span key={c} style={small}>Class {c}</span>)}
            </div>
            <div style={{ ...card, flex: "999 1 480px", minWidth: 0 }}>
              {day.lessons.map((lesson, i) => {
                const key = `${day.key}|${lesson.key}`;
                return (
                  <LessonRow
                    key={key}
                    lesson={lesson}
                    first={i === 0}
                    open={(filter !== "all") !== opened.has(key)} // a filter opens every lesson
                    onToggle={() => setOpened((o) => toggled(o, key))}
                    reviewedIds={reviewedIds}
                    onReviewed={onReviewed}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}