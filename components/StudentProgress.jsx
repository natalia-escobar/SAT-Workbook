"use client";

// components/StudentProgress.jsx
// The student's own My progress page (app/progress/page.js). A simpler version of what
// their tutor sees:
//   1. Overall progress — how much of each lesson they've done and how many they got right.
//   2. Their questions, lesson by lesson, each marked right or wrong, with a filter for
//      all / incorrect / correct. Then their quizzes (latest attempt of each).
// No dates, no Reviewed checkbox, and the correct answer is never shown.

import { useState } from "react";
import ProgressQuestionRow from "@/components/ProgressQuestionRow";
import {
  ANSWER_FILTERS,
  Expandable,
  FilterGroup,
  OverallPanel,
  OverallScore,
  QuestionLabel,
  heading,
  matchesFilter,
} from "@/components/StudentTimeline";

const card = { border: "0.5px solid #e0e0de", borderRadius: 10, padding: "14px 20px 16px", marginTop: 12 };

export default function StudentProgress({ overall, quizzes }) {
  const [filter, setFilter] = useState("all");
  const withIndex = (questions) => questions.map((qq, i) => ({ qq, i }));

  const topics = (overall ?? [])
    .map((t) => ({
      ...t,
      lessons: t.lessons
        .map((l) => ({ ...l, visible: withIndex(l.questions).filter(({ qq }) => matchesFilter(qq, filter)) }))
        .filter((l) => l.visible.length > 0),
    }))
    .filter((t) => t.lessons.length > 0);

  const taken = (quizzes ?? [])
    .map((q) => ({ ...q, visible: withIndex(q.questions).filter(({ qq }) => matchesFilter(qq, filter)) }))
    .filter((q) => q.visible.length > 0);

  const nothingYet = (overall ?? []).length === 0 && (quizzes ?? []).length === 0;

  return (
    <>
      <OverallPanel overall={overall} collapsible startOpen />

      <section>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, margin: "28px 0 4px", flexWrap: "wrap" }}>
          <h2 style={{ fontSize: 15, fontWeight: 600 }}>Your questions</h2>
          <FilterGroup label="Show" options={ANSWER_FILTERS} value={filter} onChange={setFilter} />
        </div>

        {nothingYet && <p style={{ color: "#777", fontSize: 14 }}>You haven&rsquo;t answered any questions yet.</p>}
        {!nothingYet && topics.length === 0 && taken.length === 0 && (
          <p style={{ color: "#777", fontSize: 14 }}>
            {filter === "incorrect" ? "No incorrect answers. Nice work." : "Nothing to show here yet."}
          </p>
        )}

        {topics.map((topic) => (
          <div key={topic.name} style={card}>
            <div style={heading}>{topic.name}</div>
            {topic.lessons.map((lesson) => (
              <Expandable
                key={`${lesson.key}:${filter}`}
                title={lesson.title}
                startOpen={filter !== "all"}
                score={<OverallScore lesson={lesson} />}
              >
                {lesson.visible.map(({ qq, i }) => (
                  <ProgressQuestionRow
                    key={qq.id}
                    question={qq}
                    left={<QuestionLabel question={qq} index={i} showId={false} />}
                    middle={qq.source === "classroom" && qq.answer ? `you answered ${qq.answer}` : qq.atLabel}
                  />
                ))}
              </Expandable>
            ))}
          </div>
        ))}

        {taken.length > 0 && (
          <div style={card}>
            <div style={heading}>Quizzes</div>
            {taken.map((quiz) => (
              <Expandable
                key={`${quiz.id}:${filter}`}
                title={quiz.title}
                startOpen={filter !== "all"}
                score={
                  <>
                    <strong>{quiz.score}</strong>
                    <span style={{ color: "#777" }}> of {quiz.total} correct</span>
                  </>
                }
              >
                {quiz.visible.map(({ qq, i }) => (
                  <ProgressQuestionRow
                    key={qq.id}
                    question={qq}
                    left={<strong style={{ marginRight: 10 }}>Q{i + 1}</strong>}
                    middle={qq.answered ? `you answered ${qq.answer}` : "no answer"}
                  />
                ))}
              </Expandable>
            ))}
          </div>
        )}
      </section>
    </>
  );
}