"use client";

import { useState, useRef, useEffect } from "react";
import MathContent from "./MathContent";
import DesmosGraph from "./DesmosGraph";
import GraphChoices from "./GraphChoices";
import QuestionNote from "./QuestionNote";
import { logEvent } from "@/lib/db";
import { gradeFreeResponse } from "@/lib/questions";
import swappableSteps from "@/data/swappableSteps";

const MISSES_BEFORE_HELP = 2;

/** Drop blank and "[Step 1]" placeholder steps, and any "Step 1." prefix that gives the order away. */
function cleanSteps(steps) {
  return (steps ?? [])
    .map((s) => String(s ?? "").trim().replace(/^Step \d+[.:]\s*/i, ""))
    .filter((s) => s && !/^\[.*\]$/.test(s));
}

/** Shuffle 0..count-1. The same seed always gives the same shuffle. */
function shuffled(count, seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const rand = () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 4294967296;
  };
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** A starting order. With 3+ steps, it never starts already solved. */
function startingOrder(count, fits, seed) {
  let order = shuffled(count, seed);
  for (let t = 1; t < 20 && count > 2 && order.every(fits); t++) {
    order = shuffled(count, `${seed}-${t}`);
  }
  return order;
}

function clearChoice(choice) {
  if (!choice) return;
  choice.style.borderColor = "";
  choice.style.background = "";
  choice.querySelector(".gp-checkmark")?.remove();
  const label = choice.querySelector(".mc-label");
  if (label) {
    label.style.borderColor = "";
    label.style.color = "";
    label.style.background = "";
  }
}

function GuidedPracticeCard({ gp, container, savedAnswer, onAnswered, notes, onNoteSaved, showAnswers }) {
  const problemHtml = gp.problem || "";
  const isMultipleChoice = problemHtml.includes("mc-choice") || !!gp.graphChoices;
  // bank answer without the "Answer: " prefix the adapter adds
  const answerValue = gp.rawAnswer ?? String(gp.answer || "").replace(/^Answer:\s*/i, "");
  const leftRef = useRef(null);
  const selectedChoiceRef = useRef(null);
  const dragFrom = useRef(null);

  // ── Putting the steps in order ──
  const steps = cleanSteps(gp.steps);
  const groups = swappableSteps[gp.id] ?? [];
  const needsOrdering = steps.length >= 2;

  // Is this step allowed in this slot?
  const fits = (step, slot) =>
    step === slot ||
    steps[step] === steps[slot] ||
    groups.some((g) => g.includes(step + 1) && g.includes(slot + 1));

  const [order, setOrder] = useState(() => startingOrder(steps.length, fits, gp.id ?? "guided"));
  const [locked, setLocked] = useState([]); // slots already confirmed right
  const [misses, setMisses] = useState(0);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0); // goes up with each "Try again"

  const restored = !!savedAnswer && attempt === 0;
  const solved = done || restored || showAnswers;
  const unlocked = !needsOrdering || solved;
  const ordering = needsOrdering && !solved;

  // Returning students and the tutor's Show answers switch see the original order.
  const shownOrder = done || ordering ? order : steps.map((_, i) => i);
  const freeSlots = order.map((_, i) => i).filter((i) => !locked.includes(i));

  const moveStep = (from, to) => {
    const a = freeSlots.indexOf(from);
    const b = freeSlots.indexOf(to);
    if (a < 0 || b < 0 || a === b) return;
    const moving = freeSlots.map((slot) => order[slot]);
    const [step] = moving.splice(a, 1);
    moving.splice(b, 0, step);
    const next = [...order];
    freeSlots.forEach((slot, k) => { next[slot] = moving[k]; });
    setOrder(next);
    setMessage("");
  };

  const checkOrder = () => {
    const right = order.map((_, slot) => slot).filter((slot) => fits(order[slot], slot));
    setLocked(right);
    if (right.length === order.length) {
      setDone(true);
      setMessage("");
    } else {
      setMisses((m) => m + 1);
      setMessage(`${right.length} of ${order.length} steps are in the right spot. Keep going!`);
    }
  };

  const showOrder = () => {
    setOrder(steps.map((_, i) => i));
    setDone(true);
    setMessage("");
  };

  // ── Answering ──
  const [typed, setTyped] = useState(null);
  const [submitted, setSubmitted] = useState(null);
  const typedValue = typed ?? (restored ? savedAnswer : "");
  const lastSubmitted = submitted ?? (restored ? savedAnswer : null);
  const typedResult =
    lastSubmitted && typedValue.trim() === lastSubmitted
      ? gradeFreeResponse(lastSubmitted, answerValue) === true
      : null;

  const saveAnswer = (answer, correct) => {
    if (!gp.id) return; // older problems without an id can't be saved
    logEvent({
      questionId: gp.id,
      eventType: "answered",
      answer,
      correct,
      context: "workbook",
      containerId: container,
    });
    onAnswered?.(gp.id, answer);
  };

  const styleChoice = (choice) => {
    if (selectedChoiceRef.current !== choice) clearChoice(selectedChoiceRef.current);
    const isCorrect = choice.classList.contains("correct");
    choice.style.borderColor = isCorrect ? "#1D9E75" : "#b3452e";
    choice.style.background = "#fff";
    if (isCorrect) {
      const label = choice.querySelector(".mc-label");
      if (label) {
        label.style.borderColor = "#1D9E75";
        label.style.color = "#085041";
        label.style.background = "#9FE1CB";
      }
      if (!choice.querySelector(".gp-checkmark")) {
        const check = document.createElement("div");
        check.className = "gp-checkmark";
        check.style.cssText = "width:22px;height:22px;border-radius:50%;background:#1D9E75;color:#fff;font-size:13px;font-weight:600;display:flex;align-items:center;justify-content:center;margin-left:auto;flex-shrink:0";
        check.textContent = "✓";
        choice.appendChild(check);
      }
    }
    selectedChoiceRef.current = choice;
    return isCorrect;
  };

  const onChoiceClick = (e) => {
    if (!unlocked) return;
    const choice = e.target.closest(".mc-choice");
    if (!choice) return;
    const isCorrect = styleChoice(choice);
    saveAnswer(choice.querySelector(".mc-label")?.textContent?.trim() || null, isCorrect);
  };

  const submitTyped = () => {
    const value = typedValue.trim();
    if (!unlocked || !value) return;
    setTyped(value);
    setSubmitted(value);
    saveAnswer(value, gradeFreeResponse(value, answerValue));
  };

  const restoreSaved = () => {
    if (!restored || !leftRef.current) return;
    const choice = [...leftRef.current.querySelectorAll(".mc-choice")]
      .find((c) => c.querySelector(".mc-label")?.textContent?.trim() === savedAnswer);
    if (choice) styleChoice(choice);
  };

  // the saved answer can arrive after the problem is already on screen
  useEffect(() => { restoreSaved(); }, [savedAnswer]);

  const tryAgain = () => {
    clearChoice(selectedChoiceRef.current);
    selectedChoiceRef.current = null;
    setTyped(null);
    setSubmitted(null);
    setOrder(startingOrder(steps.length, fits, Math.random()));
    setLocked([]);
    setMisses(0);
    setDone(false);
    setMessage("");
    setAttempt((n) => n + 1);
  };

  return (
    <>
      <div className={`guided-grid ${steps.length === 0 ? "no-steps" : ""}`}>
        <div
          ref={leftRef}
          className={`guided-grid-left ${unlocked ? "" : "answers-locked"}`}
          onClick={isMultipleChoice && !gp.graphChoices ? onChoiceClick : undefined}
        >
          {gp.graph && <DesmosGraph graph={gp.graph} />}
          <div className="guided-label">Problem</div>
          <MathContent html={problemHtml} className="guided-text" onRendered={restoreSaved} />

          {gp.graphChoices && (
            <div className="graph-choices-wrap">
              <GraphChoices
                key={attempt}
                choices={gp.graphChoices}
                savedAnswer={restored ? savedAnswer : null}
                onAnswer={saveAnswer}
              />
            </div>
          )}

          {!isMultipleChoice && answerValue && (
            <div style={{ textAlign: "center", marginTop: 16 }}>
              <div style={{ display: "flex", justifyContent: "center", gap: 8 }}>
                <input
                  type="text"
                  placeholder="Type your answer"
                  value={typedValue}
                  disabled={!unlocked}
                  onChange={(e) => setTyped(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submitTyped(); } }}
                  style={{
                    padding: "10px 14px",
                    border: `1.5px solid ${typedResult === null ? "#e0e0de" : typedResult ? "#1D9E75" : "#b3452e"}`,
                    borderRadius: 8,
                    fontSize: 14,
                    width: "100%",
                    maxWidth: 180,
                    textAlign: "center",
                    opacity: unlocked ? 1 : 0.5,
                  }}
                />
                <button type="button" className="nav-btn" onClick={submitTyped} disabled={!unlocked || !typedValue.trim()}>
                  Submit
                </button>
              </div>
              {typedResult !== null && (
                <div style={{ marginTop: 8, fontSize: 13, color: typedResult ? "#1D9E75" : "#b3452e" }}>
                  {typedResult ? "Correct ✓" : "Not quite. Try again."}
                </div>
              )}
            </div>
          )}

          {!unlocked && <div className="unlock-note">Put the steps in order to unlock the answer.</div>}

          {/* write-in problems have no choice to highlight, so show the answer itself */}
          {showAnswers && answerValue && !problemHtml.includes("mc-choice") && (
            <div style={{ display: "flex", justifyContent: "center" }}>
              <span className="show-answers-value">
                <span className="label">Answer</span>
                <span className="value">{answerValue}</span>
              </span>
            </div>
          )}
        </div>

        {steps.length > 0 && (
          <div className="guided-grid-right">
            <div className="guided-label">
              {ordering ? "Put the steps in order" : needsOrdering ? "Steps in order" : "Step"}
            </div>

            <div className="steps-list">
              {shownOrder.map((step, slot) => {
                const movable = ordering && !locked.includes(slot);
                const right = needsOrdering && !movable;
                const k = freeSlots.indexOf(slot);
                return (
                  <div
                    key={step}
                    className={`order-row ${movable ? "movable" : ""} ${right ? "right" : ""}`}
                    draggable={movable}
                    onDragStart={(e) => { dragFrom.current = slot; e.dataTransfer.setData("text/plain", ""); }}
                    onDragEnd={() => { dragFrom.current = null; }}
                    onDragOver={(e) => { if (movable && dragFrom.current !== null) e.preventDefault(); }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragFrom.current !== null) moveStep(dragFrom.current, slot);
                      dragFrom.current = null;
                    }}
                  >
                    <div className="order-num">{slot + 1}</div>
                    <MathContent text={steps[step]} className="step-text" />
                    {movable && (
                      <div className="order-arrows">
                        <button type="button" className="nav-btn" aria-label="Move step up" disabled={k <= 0} onClick={() => moveStep(slot, freeSlots[k - 1])}>↑</button>
                        <button type="button" className="nav-btn" aria-label="Move step down" disabled={k === freeSlots.length - 1} onClick={() => moveStep(slot, freeSlots[k + 1])}>↓</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {message && <div className="order-message" role="status">{message}</div>}
            {ordering && <button type="button" className="reveal-btn" onClick={checkOrder}>Check order</button>}
            {ordering && misses >= MISSES_BEFORE_HELP && (
              <button type="button" className="reveal-btn" onClick={showOrder}>Show me the order</button>
            )}
            {needsOrdering && (done || restored) && (
              <button type="button" className="reveal-btn" onClick={tryAgain}>Try again</button>
            )}
          </div>
        )}
      </div>
      {gp.id && <QuestionNote questionId={gp.id} initialBody={notes[gp.id]?.body} onSaved={onNoteSaved} />}
    </>
  );
}

export default function GuidedPractice({ guidedProblem, guidedSteps, guidedAnswer, guidedGraph, guidedGraphChoices, guidedProblems, guidedIds, container, savedAnswers = {}, onAnswered, notes = {}, onNoteSaved, showAnswers }) {
  const problems = guidedProblems?.length > 0
    ? guidedProblems
    : [{
        id: guidedIds?.[0],
        problem: guidedProblem,
        steps: guidedSteps,
        answer: guidedAnswer,
        graph: guidedGraph,
        graphChoices: guidedGraphChoices,
      }];

  const [currentIndex, setCurrentIndex] = useState(0);
  const gp = problems[currentIndex];

  return (
    <div>
      {problems.length > 1 && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
          <span style={{ fontSize: "11px", fontWeight: 500, textTransform: "uppercase", letterSpacing: ".05em", color: "#888" }}>
            Guided practice {currentIndex + 1} of {problems.length}
          </span>
          <div style={{ display: "flex", gap: "6px" }}>
            <button className="nav-btn" onClick={() => setCurrentIndex((i) => i - 1)} disabled={currentIndex === 0}>&larr; Prev</button>
            <button className="nav-btn" onClick={() => setCurrentIndex((i) => i + 1)} disabled={currentIndex === problems.length - 1}>Next &rarr;</button>
          </div>
        </div>
      )}
      <GuidedPracticeCard
        key={currentIndex}
        gp={gp}
        container={container}
        savedAnswer={gp.id ? savedAnswers[gp.id] : undefined}
        onAnswered={onAnswered}
        notes={notes}
        onNoteSaved={onNoteSaved}
        showAnswers={showAnswers}
      />
    </div>
  );
}