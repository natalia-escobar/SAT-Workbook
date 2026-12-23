"use client";

// components/StudentTimeline.jsx
// The tutor's and admin's page for one student:
//   1. Overall progress — how much of each lesson is done across all time.
//   2. Assigned work — each lesson with assigned questions: how many are answered and
//      correct, and each question (answered or not).
//   3. Timeline — the student's work, newest first, split into blocks: each class (tagged
//      "In class") and the independent work between classes. Inside a block it reads
//      Topic → Lesson with the score beside it, then any quizzes taken in that stretch.
//      Click a lesson or quiz for each question.
// Two filters: which questions to show (all / incorrect / correct / not yet reviewed),
// applied to assigned work and the timeline, and which timeline blocks to show
// (all / in class / independent).
// Each lesson question has a "Reviewed" checkbox the tutor ticks after going over it
// with the student.
//
// The pieces marked `export` are also used by the student's own page
// (components/StudentProgress.jsx).

import { useState } from "react";
import TutorQuestionRow from "@/components/TutorQuestionRow";
import ProgressQuestionRow from "@/components/ProgressQuestionRow";
import { setQuestionReviewed } from "@/lib/db";

const GREEN = "#2e7d32";
const KIND_FILTERS = [
  { id: "all", label: "All" },
  { id: "class", label: "In class" },
  { id: "independent", label: "Independent" },
];
export const ANSWER_FILTERS = [
  { id: "all", label: "All" },
  { id: "incorrect", label: "Incorrect" },
  { id: "correct", label: "Correct" },
];
const REVIEW_FILTER = { id: "unreviewed", label: "Not yet reviewed" };

const blockCard = { border: "0.5px solid #e0e0de", borderRadius: 10, padding: "14px 20px 16px", marginTop: 12 };
export const heading = { fontSize: 13, fontWeight: 600, color: "#777", textTransform: "capitalize", paddingBottom: 6 };
const pillFor = (kind) => ({
  fontSize: 12,
  fontWeight: 600,
  padding: "2px 10px",
  borderRadius: 999,
  border: `0.5px solid ${kind === "class" ? GREEN : "#e0e0de"}`,
  color: kind === "class" ? GREEN : "#555",
  whiteSpace: "nowrap",
});

/** Does this question pass the "which questions" filter? */
export function matchesFilter(question, filter, reviewedIds) {
  if (filter === "incorrect") return !question.correct;
  if (filter === "correct") return !!question.correct;
  if (filter === "unreviewed") return !reviewedIds?.has(question.id);
  return true;
}

/** A row of pill buttons where one is selected. */
export function FilterGroup({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <span style={{ fontSize: 12, color: "#888", marginRight: 2 }}>{label}</span>
      {options.map((f) => {
        const on = value === f.id;
        return (
          <button
            key={f.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(f.id)}
            style={{
              fontFamily: "inherit",
              fontSize: 13,
              fontWeight: on ? 600 : 400,
              padding: "5px 12px",
              borderRadius: 999,
              cursor: "pointer",
              border: `0.5px solid ${on ? "#1a1a1a" : "#e0e0de"}`,
              background: on ? "#1a1a1a" : "#fff",
              color: on ? "#fff" : "#555",
            }}
          >
            {f.label}
          </button>
        );
      })}
    </div>
  );
}

// One expandable line: title on the left, score on the right, question rows inside.
export function Expandable({ title, score, children, startOpen = false }) {
  return (
    <details open={startOpen || undefined} style={{ borderTop: "0.5px solid #eeeeec" }}>
      <summary
        style={{
          cursor: "pointer",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 16,
          listStyle: "none",
          padding: "10px 0 10px 16px",
        }}
      >
        <span style={{ fontSize: 15, fontWeight: 600, textTransform: "capitalize" }}>{title}</span>
        <span style={{ fontSize: 14, textAlign: "right" }}>{score}</span>
      </summary>
      <div style={{ margin: "0 0 12px 16px" }}>{children}</div>
    </details>
  );
}

/** "42 of 186 done · 31 correct" for one lesson, with a small bar. */
export function OverallScore({ lesson }) {
  const hasTotal = lesson.total != null && lesson.total > 0;
  const pct = hasTotal ? Math.min(100, Math.round((lesson.done / lesson.total) * 100)) : 0;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 12, justifyContent: "flex-end" }}>
      {hasTotal && (
        <span aria-hidden="true" style={{ width: 90, height: 4, borderRadius: 2, background: "#e8e8e5", overflow: "hidden", flexShrink: 0 }}>
          <span style={{ display: "block", width: `${pct}%`, height: "100%", background: "#1a1a1a" }} />
        </span>
      )}
      <span style={{ fontSize: 14, whiteSpace: "nowrap" }}>
        {hasTotal ? (
          <>
            <strong>{lesson.done}</strong>
            <span style={{ color: "#777" }}> of {lesson.total} done</span>
          </>
        ) : (
          <>
            <strong>{lesson.done}</strong>
            <span style={{ color: "#777" }}> answered</span>
          </>
        )}
        <span style={{ color: "#aaa" }}> · {lesson.correct} correct</span>
      </span>
    </span>
  );
}

/**
 * Overall progress: one line per lesson, grouped by topic.
 * With `collapsible`, it's a dropdown the viewer can open and close: closed to start on
 * the tutor page, open to start (`startOpen`) on the student's page.
 */
export function OverallPanel({ overall, collapsible = false, startOpen = false }) {
  const topics = overall ?? [];
  if (topics.length === 0) return null;

  const body = (
    <div style={blockCard}>
      {topics.map((topic, i) => (
        <div key={topic.name} style={{ marginTop: i === 0 ? 0 : 14 }}>
          <div style={heading}>{topic.name}</div>
          {topic.lessons.map((lesson) => (
            <div
              key={lesson.key}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 16,
                flexWrap: "wrap",
                borderTop: "0.5px solid #eeeeec",
                padding: "10px 0 10px 16px",
              }}
            >
              <span style={{ fontSize: 15, fontWeight: 600, textTransform: "capitalize" }}>{lesson.title}</span>
              <OverallScore lesson={lesson} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );

  if (!collapsible) {
    return (
      <section>
        <h2 style={{ fontSize: 15, fontWeight: 600, margin: "28px 0 4px" }}>Overall progress</h2>
        {body}
      </section>
    );
  }

  return (
    <details open={startOpen || undefined} style={{ marginTop: 28 }}>
      <summary
        style={{
          cursor: "pointer",
          listStyle: "none",
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          fontSize: 15,
          fontWeight: 600,
        }}
      >
        <i className="ti ti-chevron-right tutor-chevron" style={{ fontSize: 16, color: "#888" }} />
        Overall progress
      </summary>
      {body}
    </details>
  );
}

/** What goes on the left of a lesson question row. */
export function QuestionLabel({ question, index, showId }) {
  const classroom = question.source === "classroom";
  return (
    <span style={{ fontSize: 13, color: "#555" }}>
      {classroom ? (
        <>
          <strong style={{ marginRight: 10 }}>{question.problem != null ? `${question.problem}.` : "–"}</strong>
          {question.type ?? ""}
        </>
      ) : (
        <>
          {question.problem != null ? `Problem ${question.problem}` : ""}
          {question.type ? ` · ${question.type}` : ""}
        </>
      )}
      {showId && question.assigned && (
        <span
          title="This question was assigned as homework"
          style={{ marginLeft: 10, padding: "1px 8px", borderRadius: 999, background: "#FCE8E8", color: "#A62D25", fontSize: 11, fontWeight: 600 }}
        >
          Assigned
        </span>
      )}
      {showId && <span style={{ color: "#aaa", marginLeft: 8 }}>{question.id}</span>}
    </span>
  );
}

function ReviewedBox({ checked, onChange }) {
  return (
    <label
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        fontSize: 12,
        color: checked ? "#1a1a1a" : "#888",
        cursor: "pointer",
        whiteSpace: "nowrap",
        paddingTop: 12,
        flexShrink: 0,
      }}
      title="Tick once you've gone over this question with the student"
    >
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ accentColor: "#1a1a1a", cursor: "pointer" }} />
      Reviewed
    </label>
  );
}

function Lesson({ lesson, viewer, filter, reviewedIds, onReviewed }) {
  const student = viewer === "student";
  const Row = student ? ProgressQuestionRow : TutorQuestionRow;
  return (
    <Expandable
      title={lesson.title}
      startOpen={filter !== "all"}
      score={
        <>
          <strong>{lesson.correct}</strong>
          <span style={{ color: "#777" }}> of {lesson.attempted} correct</span>
          {lesson.total != null && lesson.doneOverall != null && (
            <span style={{ color: "#aaa" }}> · {lesson.doneOverall} of {lesson.total} done overall</span>
          )}
          {!student && lesson.assignedCount > 0 && (
            <span style={{ color: "#A62D25" }}> · {lesson.assignedCount} assigned</span>
          )}
        </>
      }
    >
      {lesson.visible.map(({ qq, i }) => {
        const classroom = qq.source === "classroom";
        const row = (
          <Row
            question={qq}
            left={<QuestionLabel question={qq} index={i} showId={!student} />}
            middle={classroom && qq.answer ? `${student ? "you answered" : "answered"} ${qq.answer}` : qq.atLabel}
          />
        );
        if (!onReviewed) return <div key={qq.id}>{row}</div>;
        return (
          <div key={qq.id} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0 }}>{row}</div>
            <ReviewedBox checked={reviewedIds.has(qq.id)} onChange={(v) => onReviewed(qq.id, v)} />
          </div>
        );
      })}
    </Expandable>
  );
}

// One lesson's assigned questions. Answered ones open like any other question; ones the
// student hasn't answered yet are listed in gray.
function AssignedLesson({ lesson, filter, reviewedIds, onReviewed }) {
  return (
    <Expandable
      title={lesson.title}
      startOpen={filter !== "all"}
      score={
        <>
          <strong>{lesson.answered}</strong>
          <span style={{ color: "#777" }}> of {lesson.total} answered</span>
          <span style={{ color: "#aaa" }}>
            {" "}· {lesson.correct} correct · assigned {lesson.assignedLabel}
            {lesson.dueLabel ? ` · due ${lesson.dueLabel}` : ""}
          </span>
          {lesson.overdue > 0 && <span style={{ color: "#c0392b", fontWeight: 600 }}> · {lesson.overdue} overdue</span>}
        </>
      }
    >
      {lesson.visible.map(({ qq, i }) => {
        const label = <QuestionLabel question={qq} index={i} showId />;
        if (!qq.answered) {
          return (
            <div
              key={qq.id}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "8px 4px", borderTop: "0.5px solid #f0f0ee" }}
            >
              <span style={{ opacity: 0.6 }}>{label}</span>
              {qq.overdue
                ? <span style={{ fontSize: 13, color: "#c0392b", fontWeight: 600 }}>Overdue</span>
                : <span style={{ fontSize: 13, color: "#aaa" }}>Not answered yet</span>}
            </div>
          );
        }
        const row = <TutorQuestionRow question={qq} left={label} middle={qq.atLabel} />;
        if (!onReviewed) return <div key={qq.id}>{row}</div>;
        return (
          <div key={qq.id} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0 }}>{row}</div>
            <ReviewedBox checked={reviewedIds.has(qq.id)} onChange={(v) => onReviewed(qq.id, v)} />
          </div>
        );
      })}
    </Expandable>
  );
}

function Quiz({ quiz, viewer, filter }) {
  const student = viewer === "student";
  const Row = student ? ProgressQuestionRow : TutorQuestionRow;
  return (
    <Expandable
      title={quiz.title}
      startOpen={filter !== "all"}
      score={
        <>
          <strong>{quiz.score}</strong>
          <span style={{ color: "#777" }}> of {quiz.total} correct</span>
          <span style={{ color: "#aaa" }}> · {quiz.takenLabel}</span>
        </>
      }
    >
      {quiz.visible.map(({ qq, i }) => (
        <Row
          key={qq.id}
          question={qq}
          left={
            <>
              <strong style={{ marginRight: 10 }}>Q{i + 1}</strong>
              {!student && <span style={{ color: "#777", fontSize: 13 }}>{qq.id}</span>}
            </>
          }
          middle={qq.answered ? `${student ? "you answered" : "answered"} ${qq.answer}` : "no answer"}
        />
      ))}
    </Expandable>
  );
}

export default function StudentTimeline({ timeline, overall, assigned = [], viewer = "tutor", studentId = null }) {
  const [kind, setKind] = useState("all");
  const [filter, setFilter] = useState("all");
  const [saveError, setSaveError] = useState(false);
  const all = timeline ?? [];
  const student = viewer === "student";
  const canReview = !student && !!studentId;

  // which questions are ticked "Reviewed" (starts from what was saved)
  const [reviewedIds, setReviewedIds] = useState(() => {
    const ids = new Set();
    for (const b of timeline ?? []) for (const t of b.topics) for (const l of t.lessons) for (const q of l.questions) {
      if (q.reviewed) ids.add(q.id);
    }
    for (const l of assigned ?? []) for (const q of l.questions) if (q.reviewed) ids.add(q.id);
    return ids;
  });

  const setLocal = (qid, value) =>
    setReviewedIds((prev) => {
      const next = new Set(prev);
      if (value) next.add(qid);
      else next.delete(qid);
      return next;
    });

  const onReviewed = async (qid, value) => {
    setSaveError(false);
    setLocal(qid, value); // show it right away
    const { error } = await setQuestionReviewed(studentId, qid, value);
    if (error) {
      setLocal(qid, !value); // put it back if it didn't save
      setSaveError(true);
    }
  };

  // apply both filters; drop lessons, topics and blocks left with nothing to show
  const withIndex = (questions) => questions.map((qq, i) => ({ qq, i }));
  const blocks = all
    .filter((b) => kind === "all" || b.kind === kind)
    .map((b) => {
      const topics = b.topics
        .map((t) => ({
          ...t,
          lessons: t.lessons
            .map((l) => ({ ...l, visible: withIndex(l.questions).filter(({ qq }) => matchesFilter(qq, filter, reviewedIds)) }))
            .filter((l) => l.visible.length > 0),
        }))
        .filter((t) => t.lessons.length > 0);
      // quizzes have no Reviewed checkbox, so they're left out of "Not yet reviewed"
      const quizzes = filter === "unreviewed"
        ? []
        : (b.quizzes ?? [])
            .map((q) => ({ ...q, visible: withIndex(q.questions).filter(({ qq }) => matchesFilter(qq, filter, reviewedIds)) }))
            .filter((q) => q.visible.length > 0);
      return { ...b, topics, quizzes };
    })
    .filter((b) => b.topics.length > 0 || b.quizzes.length > 0);

  const questionFilters = canReview ? [...ANSWER_FILTERS, REVIEW_FILTER] : ANSWER_FILTERS;

  // assigned work under the same Questions filter; unanswered questions only show under "All"
  const assignedLessons = (assigned ?? [])
    .map((l) => ({
      ...l,
      visible: withIndex(l.questions).filter(({ qq }) =>
        qq.answered ? matchesFilter(qq, filter, reviewedIds) : filter === "all"
      ),
    }))
    .filter((l) => l.visible.length > 0);
  const byTopic = (lessons) => {
    const topics = [];
    for (const l of lessons) {
      let t = topics.find((x) => x.name === l.topic);
      if (!t) { t = { name: l.topic, lessons: [] }; topics.push(t); }
      t.lessons.push(l);
    }
    return topics;
  };
  // unfinished work (overdue first), and work where every question is answered
  const unfinished = assignedLessons
    .filter((l) => l.answered < l.total)
    .sort((a, b) => (b.overdue > 0) - (a.overdue > 0));
  const completed = assignedLessons.filter((l) => l.answered >= l.total);
  // for the one-line summary on the closed dropdown (ignores the filter)
  const allAssigned = assigned ?? [];
  const toFinish = allAssigned.filter((l) => l.answered < l.total).length;
  const overdueCount = allAssigned.reduce((n, l) => n + (l.overdue ?? 0), 0);

  const assignedCard = (lessons) => (
    <div style={blockCard}>
      {byTopic(lessons).map((topic, i) => (
        <div key={topic.name} style={{ marginTop: i === 0 ? 0 : 12 }}>
          <div style={heading}>{topic.name}</div>
          {topic.lessons.map((lesson) => (
            <AssignedLesson
              key={`${lesson.key}:${filter}`}
              lesson={lesson}
              filter={filter}
              reviewedIds={reviewedIds}
              onReviewed={canReview ? onReviewed : null}
            />
          ))}
        </div>
      ))}
    </div>
  );
  const dropdownSummary = { cursor: "pointer", listStyle: "none", display: "inline-flex", alignItems: "center", gap: 8 };

  return (
    <>
      <OverallPanel overall={overall} collapsible />

      {saveError && (
        <p role="alert" style={{ color: "#c0392b", fontSize: 13, marginTop: 8 }}>
          That Reviewed mark didn&rsquo;t save. Try again.
        </p>
      )}

      {/* Assigned work: a dropdown, closed until clicked (it opens itself while a filter is on) */}
      {allAssigned.length > 0 && (
        <details open={filter !== "all" || undefined} style={{ marginTop: 14 }}>
          <summary style={{ ...dropdownSummary, fontSize: 15, fontWeight: 600 }}>
            <i className="ti ti-chevron-right tutor-chevron" style={{ fontSize: 16, color: "#888" }} />
            Assigned work
            <span style={{ fontSize: 13, fontWeight: 400, color: "#777" }}>
              {toFinish === 0 ? "· all done" : `· ${toFinish} ${toFinish === 1 ? "lesson" : "lessons"} to finish`}
            </span>
            {overdueCount > 0 && (
              <span style={{ fontSize: 13, fontWeight: 600, color: "#c0392b" }}>· {overdueCount} overdue</span>
            )}
          </summary>

          {unfinished.length === 0 && completed.length === 0 && (
            <p style={{ color: "#777", fontSize: 14, marginTop: 8 }}>No assigned questions match this filter.</p>
          )}
          {unfinished.length > 0 && assignedCard(unfinished)}

          {completed.length > 0 && (
            <details open={filter !== "all" || undefined} style={{ margin: "12px 0 0 4px" }}>
              <summary style={{ ...dropdownSummary, fontSize: 14, fontWeight: 600, color: "#555" }}>
                <i className="ti ti-chevron-right tutor-chevron" style={{ fontSize: 15, color: "#888" }} />
                Completed ({completed.length})
              </summary>
              {assignedCard(completed)}
            </details>
          )}
        </details>
      )}

      <section>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, margin: "28px 0 4px", flexWrap: "wrap" }}>
          <h2 style={{ fontSize: 15, fontWeight: 600 }}>Timeline</h2>
          {/* Questions also filters the Assigned work dropdown above; Work only affects the timeline */}
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <FilterGroup label="Questions" options={questionFilters} value={filter} onChange={setFilter} />
            <FilterGroup label="Work" options={KIND_FILTERS} value={kind} onChange={setKind} />
          </div>
        </div>

        {all.length === 0 && (
          <p style={{ color: "#777", fontSize: 14 }}>
            {student ? "You haven't answered any questions yet." : "No activity yet."}
          </p>
        )}
        {all.length > 0 && blocks.length === 0 && (
          <p style={{ color: "#777", fontSize: 14 }}>Nothing matches these filters.</p>
        )}

        {blocks.map((block) => (
          <div key={block.key} style={blockCard}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 16 }}>
              <div style={{ fontSize: 16, fontWeight: 600 }}>{block.title}</div>
              {block.kind !== "earlier" && (
                <span style={pillFor(block.kind)}>{block.kind === "class" ? "In class" : "Independent"}</span>
              )}
            </div>

            {block.topics.map((topic) => (
              <div key={topic.name} style={{ marginTop: 12 }}>
                <div style={heading}>{topic.name}</div>
                {topic.lessons.map((lesson) => (
                  <Lesson
                    key={`${lesson.key}:${filter}`}
                    lesson={lesson}
                    viewer={viewer}
                    filter={filter}
                    reviewedIds={reviewedIds}
                    onReviewed={canReview ? onReviewed : null}
                  />
                ))}
              </div>
            ))}

            {block.quizzes.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div style={heading}>Quizzes</div>
                {block.quizzes.map((quiz) => <Quiz key={`${quiz.key}:${filter}`} quiz={quiz} viewer={viewer} filter={filter} />)}
              </div>
            )}
          </div>
        ))}
      </section>
    </>
  );
}