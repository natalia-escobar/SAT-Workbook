"use client";

// components/HomeMenu.jsx
// The home page menu. app/page.js decides on the server whether to show the DDCUS section.

import { useState, useEffect } from "react";
import Link from "next/link";
import { StartClassButton } from "@/components/ClassSession";
import { getMyRole, getLastLessonPosition } from "@/lib/db";
import { PARABOLA_MENU, DDCUS_MENU } from "@/data/lessonMenu";
import { getMyTodo } from "@/lib/assignments";

function Collapsible({ title, defaultOpen, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ marginBottom: "8px" }}>
      <div
        onClick={() => setOpen((o) => !o)}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          cursor: "pointer",
          padding: "10px 16px",
          borderRadius: "8px",
          userSelect: "none",
        }}
      >
        <span style={{ fontSize: "15px", fontWeight: 600 }}>{title}</span>
        <i
          className={`ti ti-chevron-down`}
          style={{
            fontSize: "16px",
            color: "#aaa",
            transition: "transform .2s",
            transform: open ? "rotate(180deg)" : "rotate(0)",
          }}
        />
      </div>
      {open && <div style={{ paddingLeft: "16px", marginTop: "4px" }}>{children}</div>}
    </div>
  );
}

// One menu card. `kind="quiz"` gives it a small label so checkpoints stand out in the sequence.
function Card({ href, title, kind }) {
  const isQuiz = kind === "quiz";
  return (
    <Link
      href={href}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "16px 20px",
        border: isQuiz ? "0.5px dashed #b0b0ae" : "0.5px solid #e0e0de",
        borderRadius: "10px",
        textDecoration: "none",
        color: "#1a1a1a",
        marginTop: "8px",
      }}
    >
      <div style={{ fontSize: "16px", fontWeight: 600 }}>{title}</div>
      {isQuiz && (
        <span
          style={{
            fontSize: "12px",
            fontWeight: 600,
            letterSpacing: ".04em",
            textTransform: "uppercase",
            color: "#777",
          }}
        >
          <i className="ti ti-clock" style={{ marginRight: "4px" }} />
          Quiz
        </span>
      )}
    </Link>
  );
}

// The full list of lessons, built from data/lessonMenu.js.
// Tutors and admins see it on the home page; students use the sidebar instead.
function MenuGroups({ groups }) {
  return groups.map((g) => (
    <Collapsible key={g.title} title={g.title} defaultOpen={false}>
      {g.items.map((it) => (
        <Card key={it.href} href={it.href} title={it.title} kind={it.kind} />
      ))}
    </Collapsible>
  ));
}

function LessonMenu({ showDdcus }) {
  return (
    <>
      <Collapsible title="Parabola" defaultOpen={false}>
        <MenuGroups groups={PARABOLA_MENU} />
      </Collapsible>

      {/* Only shown to admins, DDCUS tutors, and their students. The real lock is in lib/supabase/proxy.js. */}
      {showDdcus && (
        <Collapsible title="DDCUS" defaultOpen={false}>
          <MenuGroups groups={DDCUS_MENU} />
        </Collapsible>
      )}
    </>
  );
}

// Student home: one card that reopens the lesson they were last in.
function ContinueCard({ last }) {
  return (
    <Link
      href={last.path}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "16px",
        padding: "20px 24px",
        border: "0.5px solid #e0e0de",
        borderRadius: "12px",
        background: "#fff",
        textDecoration: "none",
        color: "#1a1a1a",
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: "18px", fontWeight: 600 }}>
          {last.title}
          {last.subtitle ? ` · ${last.subtitle}` : ""}
        </div>
        <div style={{ fontSize: "14px", color: "#777", marginTop: "4px" }}>Problem {last.problem_number}</div>
      </div>
      <span
        style={{
          flexShrink: 0,
          padding: "10px 18px",
          borderRadius: "8px",
          background: "#D13B31",
          color: "#fff",
          fontSize: "14px",
          fontWeight: 500,
          whiteSpace: "nowrap",
        }}
      >
        Continue &rarr;
      </span>
    </Link>
  );
}

// Student home: one lesson with assigned work still to do. Click the line to open the
// list of assigned questions; each one links straight to that question in the lesson.
const ROLE_LABEL = { PR: "In-class practice", AQ: "Additional practice" };

// Due dates are plain days ("2026-12-12"), due by the end of that day in the student's own time.
const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dueText = (ymd) => {
  const [y, m, d] = String(ymd).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
};

function TodoItem({ item }) {
  const started = item.done > 0;
  const linkTo = (questionId) => (item.href ? `${item.href}?q=${encodeURIComponent(questionId)}` : null);
  const startHref = item.next ? linkTo(item.next.questionId) : item.href;
  const today = todayYmd();
  const overdue = !!item.due && item.due < today;

  return (
    <details
      style={{
        border: "0.5px solid #e0e0de",
        borderRadius: "12px",
        background: "#fff",
        marginTop: "8px",
      }}
    >
      <summary
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
          padding: "18px 24px",
          cursor: "pointer",
          listStyle: "none",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
          <i className="ti ti-chevron-right tutor-chevron" style={{ fontSize: "16px", color: "#aaa", flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: "17px", fontWeight: 600 }}>
              {item.topic} · {item.title}
            </div>
            <div style={{ fontSize: "14px", color: "#777", marginTop: "4px" }}>
              {item.total} question{item.total === 1 ? "" : "s"} · {item.done} done
              {item.due && (
                overdue
                  ? <span style={{ color: "#c0392b", fontWeight: 600 }}> · Overdue (was due {dueText(item.due)})</span>
                  : <span> · Due {item.due === today ? "today" : dueText(item.due)}</span>
              )}
            </div>
          </div>
        </div>
        {startHref && (
          <Link
            href={startHref}
            style={{
              flexShrink: 0,
              padding: "10px 18px",
              borderRadius: "8px",
              background: "#D13B31",
              color: "#fff",
              fontSize: "14px",
              fontWeight: 500,
              whiteSpace: "nowrap",
              textDecoration: "none",
            }}
          >
            {started ? "Continue" : "Start"} &rarr;
          </Link>
        )}
      </summary>

      <div style={{ padding: "0 24px 14px 52px" }}>
        {(item.questions ?? []).map((q) => {
          const href = linkTo(q.id);
          const row = (
            <>
              <i
                className={`ti ${q.done ? "ti-circle-check" : "ti-circle"}`}
                style={{ fontSize: "16px", color: q.done ? "#2e7d32" : "#c8c8c6", flexShrink: 0 }}
              />
              <span style={{ flex: 1, color: q.done ? "#888" : "#1a1a1a" }}>
                Problem {q.problem} · {ROLE_LABEL[q.role] ?? "Question"} {q.n}
              </span>
              {q.done ? (
                <span style={{ fontSize: "13px", color: "#888" }}>Done</span>
              ) : q.due && q.due < today ? (
                <span style={{ fontSize: "13px", color: "#c0392b", fontWeight: 600 }}>Overdue</span>
              ) : (
                <span style={{ fontSize: "13px", color: "#888" }}>{q.due ? `Due ${q.due === today ? "today" : dueText(q.due)}` : "To do"}</span>
              )}
            </>
          );
          const rowStyle = {
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "9px 0",
            borderTop: "0.5px solid #eeeeec",
            fontSize: "14px",
            textDecoration: "none",
            color: "inherit",
          };
          return href
            ? <Link key={q.id} href={href} style={rowStyle}>{row}</Link>
            : <div key={q.id} style={rowStyle}>{row}</div>;
        })}
      </div>
    </details>
  );
}

export default function HomeMenu({ showDdcus }) {
  // undefined = still checking who is signed in
  const [role, setRole] = useState(undefined);
  const [last, setLast] = useState(null);
  const [todo, setTodo] = useState([]); // lessons with assigned work not finished yet

  useEffect(() => {
    let cancelled = false;
    const giveUp = new Promise((resolve) => setTimeout(() => resolve(null), 3000));
    (async () => {
      const r = await Promise.race([getMyRole(), giveUp]);
      let pos = null;
      let open = [];
      if (r === "student") {
        const [p, t] = await Promise.all([
          getLastLessonPosition(),
          getMyTodo().catch(() => ({ items: [] })),
        ]);
        pos = p;
        open = (t?.items ?? []).filter((it) => it.done < it.total);
      }
      if (cancelled) return;
      setLast(pos);
      setTodo(open);
      setRole(r);
    })();
    return () => { cancelled = true; };
  }, []);

  if (role === undefined) return <main className="page" />;

  // ── Students ──
  if (role === "student") {
    const sectionLabel = { fontSize: "11px", fontWeight: 500, textTransform: "uppercase", letterSpacing: ".07em", color: "#888", marginBottom: "10px" };
    return (
      <main className="page">
        {/* empty spacer the same height as the old "Home" heading, so the page content keeps its position */}
        <div aria-hidden="true" style={{ fontSize: "1.6rem", fontWeight: 600, marginBottom: "20px", visibility: "hidden" }}>&nbsp;</div>

        {/* assigned work still to do, if any */}
        {todo.length > 0 && (
          <div style={{ marginBottom: "28px" }}>
            <div style={sectionLabel}>To do</div>
            {todo.map((item) => <TodoItem key={item.slug} item={item} />)}
          </div>
        )}

        {last ? (
          <>
            <div style={sectionLabel}>Continue where you left off</div>
            <ContinueCard last={last} />
          </>
        ) : todo.length > 0 ? null : (
          <p style={{ fontSize: "15px", color: "#555" }}>
            You haven&rsquo;t started a lesson yet. Open <strong>Lessons</strong> in the sidebar to begin.
          </p>
        )}
      </main>
    );
  }

  // ── Tutors and admins: unchanged ──
  return (
    <main className="page">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", marginBottom: "20px" }}>
        <h1 style={{ fontSize: "1.6rem", fontWeight: 600 }}>Practice Workbooks</h1>
        {/* tutors and admins only; students see nothing here */}
        <StartClassButton />
      </div>
      <LessonMenu showDdcus={showDdcus} />
    </main>
  );
}