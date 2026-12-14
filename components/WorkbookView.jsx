"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import ProblemStatement from "@/components/ProblemStatement";
import StepNavigator from "@/components/StepNavigator";
import GuidedPractice from "@/components/GuidedPractice";
import PracticeQuestion from "@/components/PracticeQuestion";
import DesmosGraph from "@/components/DesmosGraph";
import HowThisWorks from "@/components/HowThisWorks";
import MathContent from "@/components/MathContent";
import GraphChoices from "@/components/GraphChoices";
import ProblemNav from "./ProblemNav";
import Link from "next/link";
import useShowIds from "@/lib/useShowIds";
import useShowAnswers from "@/lib/useShowAnswers";
import { gradeFreeResponse, asQuiz } from "@/lib/questions";
import QuizView from "@/components/QuizView";
import quizzes from "@/data/quizzes";
import { logEvent, getSavedAnswers, getNotes, getLessonPosition, saveLessonPosition, getMyRole, getMyAssignedIds } from "@/lib/db";
import QuestionNote from "@/components/QuestionNote";

/**
 * Build the stop sequence: every problem, with a mini quiz slot inserted after any
 * problem listed in topic.miniQuizzes ({ [problemNumber]: quizId }).
 */
function buildSlots(topic) {
  const minis = topic.miniQuizzes || {};
  const slots = [];
  topic.workedProblems.forEach((_, i) => {
    slots.push({ type: "problem", problemIndex: i });
    const quizId = minis[i + 1];
    if (quizId) slots.push({ type: "quiz", quizId, afterProblem: i + 1 });
  });
  return slots;
}

/** Every question id this topic renders, so notes can be fetched in one call. */
function collectIds(topic) {
  const ids = [];
  for (const p of topic.workedProblems) {
    if (p.workedExamples?.length) p.workedExamples.forEach((ex) => ex.id && ids.push(ex.id));
    else if (p.id) ids.push(p.id);
    p.guidedIds?.forEach((id) => ids.push(id));
    p.practice?.forEach((q) => q.id && ids.push(q.id));
    p.additionalPractice?.forEach((q) => q.id && ids.push(q.id));
  }
  return ids;
}

function SectionAccordion({ icon, title, defaultOpen, children }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={`section-accordion ${open ? "open" : ""}`}>
      <div className="section-accordion-header" onClick={() => setOpen((o) => !o)}>
        <span className="section-accordion-title">
          <i className={`ti ${icon}`} />
          {title}
        </span>
        <i className="ti ti-chevron-down section-accordion-chevron" />
      </div>
      <div className="section-accordion-body">
        {open && children}
      </div>
    </div>
  );
}

function WorkedExampleCarousel({ problem, problemIndex, showIds, showAnswers, notes, onNoteSaved }) {
  // Normalize: use workedExamples array if present, otherwise wrap the single example
  const examples = problem.workedExamples && problem.workedExamples.length > 0
    ? problem.workedExamples
    : [{ id: problem.id, problem: problem.problem, graph: problem.graph, graphChoices: problem.graphChoices, steps: problem.steps, answer: problem.answer }];

  const [exampleIndex, setExampleIndex] = useState(0);
  const example = examples[exampleIndex];
  const multi = examples.length > 1;

  useEffect(() => {
    if (window.MathJax) window.MathJax.typesetPromise();
  }, [exampleIndex]);

  return (
    <>
      {multi && (
        <div className="example-carousel-nav">
          <button
            className="example-carousel-arrow"
            onClick={() => setExampleIndex((i) => Math.max(0, i - 1))}
            disabled={exampleIndex === 0}
            aria-label="Previous example"
          >
            <i className="ti ti-chevron-left" />
          </button>
          <span className="example-carousel-label">Example {exampleIndex + 1} of {examples.length}</span>
          <div className="example-carousel-dots">
            {examples.map((_, i) => (
              <button
                key={i}
                className={`example-carousel-dot ${i === exampleIndex ? "active" : ""}`}
                onClick={() => setExampleIndex(i)}
                aria-label={`Example ${i + 1}`}
              />
            ))}
          </div>
          <button
            className="example-carousel-arrow"
            onClick={() => setExampleIndex((i) => Math.min(examples.length - 1, i + 1))}
            disabled={exampleIndex === examples.length - 1}
            aria-label="Next example"
          >
            <i className="ti ti-chevron-right" />
          </button>
        </div>
      )}

      <div className="problem-steps-grid">
        <div className="psg-left" key={`ex-left-${problemIndex}-${exampleIndex}`}>
          {example.graph && <DesmosGraph graph={example.graph} />}
          <div className="problem-label">
            {multi ? `Example ${exampleIndex + 1}` : "Example"}
            {showIds && example.id && <span className="qid">{example.id}</span>}
          </div>
          <ProblemStatement problem={example.problem} />
          {example.graphChoices && <GraphChoices choices={example.graphChoices} readOnly={true} />}
          {/* write-in examples have no choice to highlight, so show the answer itself */}
          {showAnswers && example.answer && !String(example.problem || "").includes("mc-choice") && (
            <div style={{ display: "flex", justifyContent: "center" }}>
              <span className="show-answers-value">
                <span className="label">Answer</span>
                <span className="value">{example.answer}</span>
              </span>
            </div>
          )}
        </div>
        <div className="psg-right">
          {/* All step navigators stay mounted so each example remembers its step position */}
          {examples.map((ex, i) => (
            <div key={`ex-steps-${problemIndex}-${i}`} style={{ display: i === exampleIndex ? "block" : "none" }}>
              <StepNavigator steps={ex.steps} />
            </div>
          ))}
        </div>
      </div>
      {example.id && <QuestionNote questionId={example.id} initialBody={notes[example.id]?.body} onSaved={onNoteSaved} />}
    </>
  );
}

function AdditionalPracticeQuestion({ text, index, graph, graphChoices, id, showIds, showAnswers, container, savedAnswer, onAnswered, answer, notes, onNoteSaved, assigned, startOpen }) {
  const [open, setOpen] = useState(!!startOpen);
  const boxRef = useRef(null);
  const cardRef = useRef(null);
  // arriving from the to-do list: bring this question into view
  useEffect(() => {
    if (!startOpen) return;
    const t = setTimeout(() => cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
    return () => clearTimeout(t);
  }, []);
  const isMultipleChoice = text.includes("mc-choice") || graphChoices;
  const [typed, setTyped] = useState("");
  const [savedFlag, setSavedFlag] = useState(false);

  // restore a saved free-response answer
  useEffect(() => {
    if (!isMultipleChoice && savedAnswer) { setTyped(savedAnswer); setSavedFlag(true); }
  }, [savedAnswer]);

  const submitTyped = () => {
    const value = typed.trim();
    if (!value) return;
    logEvent({
      questionId: id,
      eventType: "answered",
      answer: value,
      correct: gradeFreeResponse(value, answer),
      context: "workbook",
      containerId: container,
    });
    onAnswered?.(id, value);
    setSavedFlag(true);
  };

  const applySaved = () => {
  if (!savedAnswer || !boxRef.current) return;
  boxRef.current.querySelectorAll(".mc-choice").forEach((c) => {
    const label = c.querySelector(".mc-label")?.textContent?.trim();
    c.style.outline = label === savedAnswer ? "2px solid #1a1a1a" : "";
  });
};

  useEffect(() => { if (open) applySaved(); }, [savedAnswer]);

  const handleChoiceClick = (e) => {
    const choice = e.target.closest(".mc-choice");
    if (!choice) return;
    const parent = choice.closest(".mc-choices") || choice.parentElement;
    parent.querySelectorAll(".mc-choice").forEach((c) => {
      c.style.outline = "";
    });
    choice.style.outline = "2px solid #1a1a1a";
    const letter = choice.querySelector(".mc-label")?.textContent?.trim() || null;
    logEvent({
      questionId: id,
      eventType: "answered",
      answer: letter,
      correct: choice.classList.contains("correct"),
      context: "workbook",
      containerId: container,
    });
    onAnswered?.(id, letter);
  };

  return (
    <div className="additional-practice-card" ref={cardRef}>
      <div
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}
        onClick={() => setOpen((o) => !o)}
      >
        <div className="practice-num" style={{ marginBottom: 0 }}>
          Problem {index + 1}
          {assigned && <span className="assigned-tag">Assigned</span>}
          {showIds && id && <span className="qid" style={{ marginLeft: 12, float: "none" }}>{id}</span>}
        </div>
        <i className={`ti ti-chevron-down`} style={{ fontSize: "16px", color: "#aaa", transition: "transform .2s", transform: open ? "rotate(180deg)" : "rotate(0)" }} />
      </div>
      {open && (
        <div style={{ marginTop: "12px" }}>
          {graph && <DesmosGraph graph={graph} />}
          <div ref={boxRef} onClick={isMultipleChoice ? handleChoiceClick : undefined}>
            <MathContent html={text} className="practice-text" onRendered={applySaved} />
          </div>
          {graphChoices && (
            <GraphChoices
              choices={graphChoices}
              showFeedback={false}
              savedAnswer={savedAnswer}
              onAnswer={(label, isCorrect) => {
                logEvent({
                  questionId: id,
                  eventType: "answered",
                  answer: label,
                  correct: isCorrect,
                  context: "workbook",
                  containerId: container,
                });
                onAnswered?.(id, label);
              }}
            />
          )}
          {!isMultipleChoice && !graphChoices && (
            <div style={{ display: "flex", justifyContent: "center", marginTop: "16px" }}>
              <input
                type="text"
                placeholder="Type your answer"
                value={typed}
                onChange={(e) => { setTyped(e.target.value); setSavedFlag(false); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submitTyped(); } }}
                style={{ 
                  padding: "10px 14px", 
                  border: "1.5px solid #e0e0de", 
                  borderRadius: "8px", 
                  fontSize: "14px", 
                  width: "220px", 
                  textAlign: "center" 
                }}
              />
              <button
                type="button"
                className="nav-btn"
                onClick={submitTyped}
                disabled={savedFlag}
                style={savedFlag ? { color: "#1D9E75", borderColor: "#1D9E75", opacity: 1 } : undefined}
              >
              {savedFlag ? "Saved ✓" : "Submit"}
              </button>
            </div>
          )}
          {showAnswers && answer && (
            <div style={{ display: "flex", justifyContent: "center" }}>
              <span className="show-answers-value">
                <span className="label">Answer</span>
                <span className="value">{answer}</span>
              </span>
            </div>
          )}
          <QuestionNote questionId={id} initialBody={notes[id]?.body} onSaved={onNoteSaved} />
        </div>
      )}
    </div>
  );
}

export default function WorkbookView({ topic }) {
  const slots = useMemo(() => buildSlots(topic), [topic]);
  const [slotIndex, setSlotIndex] = useState(0);
  const slot = slots[slotIndex];
  const isQuizSlot = slot.type === "quiz";
  // For a quiz slot, keep the previous problem's index so hooks below have something to key on.
  const problemIndex = isQuizSlot ? slot.afterProblem - 1 : slot.problemIndex;
  const problem = topic.workedProblems[problemIndex];
  const showIds = useShowIds();
  const showAnswers = useShowAnswers(); // tutor switch in the sidebar
  const [saved, setSaved] = useState({});
  const [notes, setNotes] = useState({});
  const onNoteSaved = (qid, body) => setNotes((n) => ({ ...n, [qid]: { ...n[qid], body } }));
  const container = topic.slug || topic.name;

    useEffect(() => {
    getSavedAnswers(container).then(setSaved);
    getNotes(collectIds(topic)).then(setNotes);
  }, [container]);

  // ── Resume: a student reopens the lesson on the problem they were last on ──
  // `ready` stays false until the saved position has been checked, so nothing is
  // shown, logged, or saved for problem 1 before the jump happens.
  const [ready, setReady] = useState(false);
  // a question the student was sent to from their to-do list (?q=<question id>)
  const [focusId, setFocusId] = useState(null);
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("q");
    if (wanted) {
      const p = topic.workedProblems.findIndex((prob) =>
        [...(prob.practice || []), ...(prob.additionalPractice || [])].some((x) => x.id === wanted)
      );
      const i = p >= 0 ? slots.findIndex((s) => s.type === "problem" && s.problemIndex === p) : -1;
      if (i >= 0) {
        // go straight to that problem instead of where they left off
        setFocusId(wanted);
        setSlotIndex(i);
        setReady(true);
        return;
      }
    }
    let cancelled = false;
    const giveUp = new Promise((resolve) => setTimeout(() => resolve(null), 2000));
    Promise.race([getLessonPosition(container), giveUp])
      .then((pos) => {
        if (cancelled || !pos) return;
        const i = slots.findIndex((s) => s.type === "problem" && s.problemIndex === pos.problem_number - 1);
        if (i > 0) setSlotIndex(i);
      })
      .finally(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, [container]);

  // ── Bubble progress (students only) ──
  // A problem is "done" when every in-class practice and additional practice question
  // has a saved answer (right or wrong), "partial" when only some do.
  const [isStudent, setIsStudent] = useState(false);
  const [assignedIds, setAssignedIds] = useState(() => new Set()); // questions assigned to this student
  useEffect(() => {
    let cancelled = false;
    getMyRole().then((r) => {
      if (cancelled) return;
      setIsStudent(r === "student");
      if (r === "student") getMyAssignedIds().then((ids) => { if (!cancelled) setAssignedIds(ids); });
    });
    return () => { cancelled = true; };
  }, []);
  const progress = useMemo(
    () =>
      topic.workedProblems.map((p) => {
        const ids = [...(p.practice || []), ...(p.additionalPractice || [])]
          .map((q) => q.id)
          .filter(Boolean);
        if (ids.length === 0) return "";
        const answered = ids.filter((qid) => qid in saved).length;
        if (answered === 0) return "";
        return answered === ids.length ? "done" : "partial";
      }),
    [topic, saved]
  );

  // problems that still have an assigned question to answer (red dot on the bubble)
  const todoProblems = useMemo(() => {
    const set = new Set();
    if (assignedIds.size === 0) return set;
    topic.workedProblems.forEach((p, i) => {
      const open = [...(p.practice || []), ...(p.additionalPractice || [])]
        .some((q) => q.id && assignedIds.has(q.id) && !(q.id in saved));
      if (open) set.add(i);
    });
    return set;
  }, [topic, assignedIds, saved]);

  // Remember the problem they're on each time it changes.
  useEffect(() => {
    if (!ready) return;
    saveLessonPosition({
      containerId: container,
      problemNumber: problemIndex + 1,
      path: window.location.pathname,
      title: topic.name,
      subtitle: topic.lesson || null,
    });
  }, [ready, slotIndex]);

  useEffect(() => {
    if (!ready) return;
    if (window.MathJax) window.MathJax.typesetPromise();
    if (isQuizSlot) return;
    logEvent({
      questionId: problem.id || problem.workedExamples?.[0]?.id,
      eventType: "viewed",
      context: "workbook",
      containerId: topic.slug || topic.name,
    });
  }, [slotIndex, ready]);

  // Brief blank while the saved position is looked up (avoids a flash of problem 1).
  if (!ready) return <main className="page" />;

  // ── Mini quiz stop ──
  if (isQuizSlot) {
    const def = quizzes[slot.quizId];
    const nextProblem = slot.afterProblem + 1;
    const hasNext = slotIndex < slots.length - 1;
    return (
      <main className={`page ${showAnswers ? "show-answers" : ""}`}>
        <Link href="/" className="back-link">
          <i className="ti ti-arrow-left" />
          All workbooks
        </Link>
        <div style={{ marginBottom: "16px" }}>
            <h1 style={{ fontSize: "1.6rem", fontWeight: 600, marginBottom: "4px" }}>{topic.name}</h1>
            {topic.lesson && <p style={{ fontSize: "15px", color: "#555", margin: 0 }}>{topic.lesson}</p>}
        </div>
        <ProblemNav slots={slots} slotIndex={slotIndex} setSlotIndex={setSlotIndex} showIds={showIds} progress={isStudent ? progress : undefined} todo={isStudent ? todoProblems : undefined} />
        {def ? (
          <div className="mini-quiz-card">
            <QuizView
              key={slot.quizId}
              quiz={asQuiz(def)}
              inline
              onContinue={hasNext ? () => setSlotIndex((i) => i + 1) : undefined}
              continueLabel={hasNext ? `Continue to problem ${nextProblem}` : "Done"}
            />
          </div>
        ) : (
          <p style={{ color: "#c0392b" }}>Quiz "{slot.quizId}" isn't in data/quizzes/index.js.</p>
        )}
      </main>
    );
  }

  return (
    <main className={`page ${showAnswers ? "show-answers" : ""}`}>
      <Link href="/" className="back-link">
        <i className="ti ti-arrow-left" />
        All workbooks
      </Link>
      <div style={{ marginBottom: "16px" }}>
          <h1 style={{ fontSize: "1.6rem", fontWeight: 600, marginBottom: "4px" }}>{topic.name}</h1>
          {topic.lesson && <p style={{ fontSize: "15px", color: "#555", margin: 0 }}>{topic.lesson}</p>}
      </div>
      {/* <h1 style={{ fontSize: "1.6rem", fontWeight: 600, marginBottom: "16px" }}>{topic.name}</h1> */}
      {/* <HowThisWorks /> */}
      <ProblemNav slots={slots} slotIndex={slotIndex} setSlotIndex={setSlotIndex} showIds={showIds} progress={isStudent ? progress : undefined} todo={isStudent ? todoProblems : undefined} />

      <SectionAccordion icon="ti-book" title="Worked example" defaultOpen={true} key={`we-${problemIndex}`}>
        <WorkedExampleCarousel problem={problem} problemIndex={problemIndex} showIds={showIds} showAnswers={showAnswers} notes={notes} onNoteSaved={onNoteSaved} key={`wec-${problemIndex}`} />
      </SectionAccordion>

      <SectionAccordion icon="ti-checkbox" title="Guided practice — follow the steps" defaultOpen={false} key={`gp-${problemIndex}`}>
        {showIds && problem.guidedIds && <div className="qid" style={{ float: "none", marginBottom: 8 }}>{problem.guidedIds.join("  ·  ")}</div>}
        <GuidedPractice
          key={problemIndex}
          guidedProblem={problem.guidedProblem}
          guidedSteps={problem.guidedSteps}
          guidedAnswer={problem.guidedAnswer}
          guidedAnswerValue={problem.guidedAnswerValue}
          guidedScreenshot={problem.guidedScreenshot}
          guidedGraph={problem.guidedGraph}
          guidedGraphChoices={problem.guidedGraphChoices}
          guidedProblems={problem.guidedProblems}
          guidedIds={problem.guidedIds}
          showAnswers={showAnswers}
          container={topic.slug || topic.name}
          savedAnswers={saved}
          onAnswered={(qid, letter) => setSaved((s) => ({ ...s, [qid]: letter }))}
          notes={notes}
          onNoteSaved={onNoteSaved}
        />
      </SectionAccordion>

      {problem.practice && problem.practice.length > 0 && (
      <SectionAccordion icon="ti-pencil" title="In-class practice problems" defaultOpen={problem.practice.some((p) => p.id === focusId)} key={`pp-${problemIndex}`}>
        {problem.practice.map((p, i) => (
          <AdditionalPracticeQuestion key={`${problemIndex}-pp-${i}`} text={p.text} index={i} graph={p.graph} graphChoices={p.graphChoices} id={p.id} showIds={showIds} showAnswers={showAnswers} container={topic.slug || topic.name} savedAnswer={saved[p.id]} onAnswered={(qid, letter) => setSaved((s) => ({ ...s, [qid]: letter }))} answer={p.answer} notes={notes} onNoteSaved={onNoteSaved} assigned={isStudent && assignedIds.has(p.id)} startOpen={p.id === focusId}/>
        ))}
      </SectionAccordion>
      )}

      {problem.additionalPractice && problem.additionalPractice.length > 0 && (
        <div style={{ borderTop: "1px solid #e0e0de", margin: "20px 0" }} />
      )}
      {problem.additionalPractice && problem.additionalPractice.length > 0 && (
        <SectionAccordion icon="ti-notebook" title="Additional practice" defaultOpen={problem.additionalPractice.some((p) => p.id === focusId)} key={`ap-${problemIndex}`}>
          {problem.additionalPractice.map((p, i) => (
            <AdditionalPracticeQuestion key={`${problemIndex}-ap-${i}`} text={p.text} index={i} graph={p.graph} graphChoices={p.graphChoices} id={p.id} showIds={showIds} showAnswers={showAnswers} container={topic.slug || topic.name} savedAnswer={saved[p.id]} onAnswered={(qid, letter) => setSaved((s) => ({ ...s, [qid]: letter }))} answer={p.answer} notes={notes} onNoteSaved={onNoteSaved} assigned={isStudent && assignedIds.has(p.id)} startOpen={p.id === focusId}/>
          ))}
        </SectionAccordion>
      )}
    </main>
  );
}