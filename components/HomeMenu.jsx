"use client";

// components/HomeMenu.jsx
// The home page menu. app/page.js decides on the server whether to show the DDCUS section.

import { useState, useEffect } from "react";
import Link from "next/link";
import { StartClassButton } from "@/components/ClassSession";
import { getMyRole, getLastLessonPosition } from "@/lib/db";
import { PARABOLA_MENU, DDCUS_MENU } from "@/data/lessonMenu";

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

export default function HomeMenu({ showDdcus }) {
  // undefined = still checking who is signed in
  const [role, setRole] = useState(undefined);
  const [last, setLast] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const giveUp = new Promise((resolve) => setTimeout(() => resolve(null), 3000));
    (async () => {
      const r = await Promise.race([getMyRole(), giveUp]);
      const pos = r === "student" ? await getLastLessonPosition() : null;
      if (cancelled) return;
      setLast(pos);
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

        {last ? (
          <>
            <div style={sectionLabel}>Continue where you left off</div>
            <ContinueCard last={last} />
          </>
        ) : (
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