"use client";

// components/AssignWork.jsx
// The "Assign work" button and the window it opens. A tutor or admin ticks the questions
// to assign, lesson by lesson. Additional practice is shown by default; a switch adds
// in-class practice. Used on a student's page (one student) and on the roster beside a
// group (several students, each can be unticked).
//
//   <AssignWorkButton students={[{ id, name }]} />
//
// Ticking a question and saving assigns it to every ticked student. Unticking one that
// was already assigned removes it. Each question shows whether it's already been answered.

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import QuestionCard from "@/components/QuestionCard";
import { getAssignPicker, saveAssignments, getQuestionPreview } from "@/lib/assignments";

const ROLE_LABEL = { PR: "In-class practice", AQ: "Additional practice" };

// "2026-12-12" → "Dec 12"
const prettyDate = (ymd) => {
  const [y, m, d] = String(ymd).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const buttonStyle = {
  fontFamily: "inherit",
  fontSize: 14,
  padding: "6px 12px",
  border: "0.5px solid #b0b0ae",
  borderRadius: 8,
  background: "#fff",
  color: "#1a1a1a",
  cursor: "pointer",
  whiteSpace: "nowrap",
};
const primaryStyle = { ...buttonStyle, background: "#1a1a1a", borderColor: "#1a1a1a", color: "#fff", fontWeight: 600 };

function QuestionLine({ q, checked, onToggle, note }) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(null); // null = not loaded, { content } or { error }

  const togglePreview = async () => {
    const next = !open;
    setOpen(next);
    if (next && !preview) {
      const res = await getQuestionPreview(q.id);
      setPreview(res.ok ? { content: res.content } : { error: res.error });
    }
  };

  return (
    <div style={{ borderTop: "0.5px solid #f0f0ee" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 4px" }}>
        <input
          type="checkbox"
          id={`assign-${q.id}`}
          checked={checked}
          onChange={(e) => onToggle(e.target.checked)}
          style={{ accentColor: "#1a1a1a", cursor: "pointer" }}
        />
        <label htmlFor={`assign-${q.id}`} style={{ flex: 1, fontSize: 14, cursor: "pointer" }}>
          {ROLE_LABEL[q.role]} {q.n}
          <span style={{ color: "#aaa", fontSize: 12, marginLeft: 8 }}>{q.id}</span>
        </label>
        {note && <span style={{ fontSize: 12, color: "#888", whiteSpace: "nowrap" }}>{note}</span>}
        <button
          type="button"
          onClick={togglePreview}
          aria-expanded={open}
          style={{ background: "none", border: "none", font: "inherit", fontSize: 12, color: "#555", cursor: "pointer", textDecoration: "underline" }}
        >
          {open ? "hide" : "view"}
        </button>
      </div>
      {open && (
        <div style={{ margin: "2px 0 10px 26px", padding: 14, border: "0.5px solid #e0e0de", borderRadius: 8, background: "#fafaf8" }}>
          {!preview && <span style={{ fontSize: 13, color: "#777" }}>Loading…</span>}
          {preview?.error && <span style={{ fontSize: 13, color: "#c0392b" }}>{preview.error}</span>}
          {preview?.content && <QuestionCard question={preview.content} selected={null} correct={false} showCorrect />}
        </div>
      )}
    </div>
  );
}

// Also opened by components/ClassSession.jsx after a class ends (with classSessionId, so
// the lessons covered in that class come first).
export function AssignWindow({
  students: initialStudents,
  classSessionId = null,
  onClose,
  title = "Assign work",
  cancelLabel = "Cancel",
  intro = null,
}) {
  const router = useRouter();
  const [data, setData] = useState(null); // picker data once loaded
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showInClass, setShowInClass] = useState(false);
  const [dueDate, setDueDate] = useState(""); // "YYYY-MM-DD", or "" for no due date
  const [updateExisting, setUpdateExisting] = useState(false);
  const [picked, setPicked] = useState(() => new Set(initialStudents.map((s) => s.id))); // students ticked
  const [changes, setChanges] = useState(() => new Map()); // questionId → true/false the tutor set

  useEffect(() => {
    let cancelled = false;
    getAssignPicker(initialStudents.map((s) => s.id), classSessionId).then((res) => {
      if (cancelled) return;
      if (!res.ok) { setError(res.error); return; }
      setData(res);
      setPicked(new Set(res.students.map((s) => s.id)));
    });
    return () => { cancelled = true; };
  }, []);

  // close on Escape
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pickedIds = useMemo(() => (data ? data.students.filter((s) => picked.has(s.id)).map((s) => s.id) : []), [data, picked]);

  // for the ticked students: how many have each question assigned / answered
  const counts = useMemo(() => {
    const assigned = new Map();
    const answered = new Map();
    if (data) {
      for (const sid of pickedIds) {
        for (const qid of data.assigned[sid] ?? []) assigned.set(qid, (assigned.get(qid) ?? 0) + 1);
        for (const qid of data.answered[sid] ?? []) answered.set(qid, (answered.get(qid) ?? 0) + 1);
      }
    }
    return { assigned, answered };
  }, [data, pickedIds]);

  const n = pickedIds.length;
  const assignedToAll = (qid) => n > 0 && (counts.assigned.get(qid) ?? 0) === n;
  const isChecked = (qid) => (changes.has(qid) ? changes.get(qid) : assignedToAll(qid));
  const toggle = (qid, value) =>
    setChanges((prev) => {
      const next = new Map(prev);
      if (value === assignedToAll(qid)) next.delete(qid); // back to how it was
      else next.set(qid, value);
      return next;
    });

  const noteFor = (qid) => {
    const parts = [];
    const as = counts.assigned.get(qid) ?? 0;
    const an = counts.answered.get(qid) ?? 0;
    if (as > 0 && as < n) parts.push(`assigned to ${as} of ${n}`);
    if (an > 0) parts.push(n === 1 ? "already answered" : `answered by ${an} of ${n}`);
    // due date already on this question, when every ticked student who has it shares one date
    const dates = new Set(pickedIds.map((sid) => data?.due?.[sid]?.[qid]).filter(Boolean));
    if (dates.size === 1) parts.push(`due ${prettyDate([...dates][0])}`);
    return parts.join(" · ");
  };

  // what Save will do
  const slugOf = useMemo(() => {
    const map = new Map();
    for (const l of data?.lessons ?? []) for (const p of l.problems) for (const q of p.questions) map.set(q.id, l.slug);
    return map;
  }, [data]);
  const toAdd = [...changes].filter(([qid, v]) => v && !assignedToAll(qid)).map(([qid]) => ({ id: qid, slug: slugOf.get(qid) }));
  const toRemove = [...changes].filter(([qid, v]) => !v && assignedToAll(qid)).map(([qid]) => qid);
  const nothingToSave = toAdd.length === 0 && toRemove.length === 0 && !updateExisting;

  const save = async () => {
    setError(null);
    if (n === 0) { setError("Tick at least one student."); return; }
    setSaving(true);
    const res = await saveAssignments({
      studentIds: pickedIds, add: toAdd, remove: toRemove, classSessionId,
      dueDate: dueDate || null, updateExisting,
    });
    setSaving(false);
    if (!res.ok) { setError(res.error); return; }
    router.refresh();
    onClose();
  };

  const visible = (q) => showInClass || q.role === "AQ" || isChecked(q.id);
  // lessons (and problems) worked on in the class this window was opened for, if any
  const covered = useMemo(
    () => new Map((data?.covered ?? []).map((c) => [c.slug, new Set(c.problems)])),
    [data]
  );
  // sections to list: lessons covered in class first, then everything else by topic
  const topics = useMemo(() => {
    const map = new Map();
    const inClass = [];
    for (const l of data?.lessons ?? []) {
      if (covered.has(l.slug)) { inClass.push(l); continue; }
      if (!map.has(l.topic)) map.set(l.topic, []);
      map.get(l.topic).push(l);
    }
    const sections = [...map.entries()];
    if (inClass.length) sections.unshift(["Covered in this class", inClass]);
    return sections;
  }, [data, covered]);

  const summary = [
    toAdd.length ? `${toAdd.length} to assign` : null,
    toRemove.length ? `${toRemove.length} to remove` : null,
    toAdd.length && dueDate ? `due ${prettyDate(dueDate)}` : null,
  ].filter(Boolean).join(" · ");

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.35)", zIndex: 2000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "5vh 16px" }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Assign work"
        onClick={(e) => e.stopPropagation()}
        style={{ background: "#fff", borderRadius: 12, width: "100%", maxWidth: 720, maxHeight: "90vh", display: "flex", flexDirection: "column", border: "0.5px solid #bbb" }}
      >
        {/* header */}
        <div style={{ padding: "18px 22px 12px", borderBottom: "0.5px solid #e0e0de" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <h2 style={{ fontSize: 18, fontWeight: 600 }}>{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" style={{ background: "none", border: "none", cursor: "pointer", fontSize: 18, color: "#888" }}>
              <i className="ti ti-x" />
            </button>
          </div>

          {intro && <p style={{ fontSize: 13, color: "#777", marginTop: 4 }}>{intro}</p>}
          {data && data.students.length === 1 && (
            <p style={{ fontSize: 14, color: "#555", marginTop: 4 }}>For {data.students[0].name}</p>
          )}
          {data && data.students.length > 1 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", marginTop: 8 }}>
              {data.students.map((s) => (
                <label key={s.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={picked.has(s.id)}
                    onChange={(e) => {
                      setPicked((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(s.id);
                        else next.delete(s.id);
                        return next;
                      });
                    }}
                    style={{ accentColor: "#1a1a1a" }}
                  />
                  {s.name}
                </label>
              ))}
            </div>
          )}

          {/* due date for what's assigned in this save (optional) */}
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px 16px", marginTop: 12 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14 }}>
              Due
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                style={{ fontFamily: "inherit", fontSize: 14, padding: "5px 8px", border: "0.5px solid #b0b0ae", borderRadius: 8 }}
              />
            </label>
            {dueDate && (
              <button type="button" onClick={() => setDueDate("")} style={{ background: "none", border: "none", font: "inherit", fontSize: 12, color: "#555", cursor: "pointer", textDecoration: "underline" }}>
                clear
              </button>
            )}
            <span style={{ fontSize: 12, color: "#888" }}>
              {dueDate ? "Due by the end of that day." : "Optional. Leave blank for no due date."}
            </span>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#555", marginTop: 8, cursor: "pointer" }}>
            <input type="checkbox" checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)} style={{ accentColor: "#1a1a1a" }} />
            {dueDate
              ? "Also put this due date on work already assigned"
              : "Also remove the due date from work already assigned"}
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#555", marginTop: 8, cursor: "pointer" }}>
            <input type="checkbox" checked={showInClass} onChange={(e) => setShowInClass(e.target.checked)} style={{ accentColor: "#1a1a1a" }} />
            Show in-class practice too
          </label>
        </div>

        {/* lessons */}
        <div style={{ padding: "6px 22px 12px", overflowY: "auto", flex: 1 }}>
          {!data && !error && <p style={{ fontSize: 14, color: "#777", padding: "16px 0" }}>Loading…</p>}

          {topics.map(([topic, lessons]) => (
            <div key={topic} style={{ marginTop: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#777", paddingBottom: 4 }}>{topic}</div>
              {lessons.map((l) => {
                const questions = l.problems.flatMap((p) => p.questions);
                const chosen = questions.filter((q) => isChecked(q.id)).length;
                return (
                  <details key={l.slug} open={covered.has(l.slug) || undefined} style={{ borderTop: "0.5px solid #eeeeec" }}>
                    <summary style={{ cursor: "pointer", listStyle: "none", display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, padding: "10px 0 10px 8px" }}>
                      <span style={{ fontSize: 15, fontWeight: 600 }}>{l.title}</span>
                      <span style={{ fontSize: 13, color: chosen ? "#1a1a1a" : "#aaa" }}>{chosen ? `${chosen} assigned` : "none assigned"}</span>
                    </summary>
                    <div style={{ margin: "0 0 12px 8px" }}>
                      {l.problems.map((p) => {
                        const shown = p.questions.filter(visible);
                        if (shown.length === 0) return null;
                        return (
                          <div key={p.problem} style={{ marginTop: 8 }}>
                            <div style={{ fontSize: 12, fontWeight: 600, color: "#888", textTransform: "uppercase", letterSpacing: ".04em" }}>
                              Problem {p.problem}
                              {covered.get(l.slug)?.has(p.problem) && (
                                <span style={{ marginLeft: 8, color: "#2e7d32", textTransform: "none", letterSpacing: 0 }}>covered in class</span>
                              )}
                            </div>
                            {shown.map((q) => (
                              <QuestionLine key={q.id} q={q} checked={isChecked(q.id)} onToggle={(v) => toggle(q.id, v)} note={noteFor(q.id)} />
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  </details>
                );
              })}
            </div>
          ))}
        </div>

        {/* footer */}
        <div style={{ padding: "12px 22px 16px", borderTop: "0.5px solid #e0e0de", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <span role={error ? "alert" : undefined} style={{ fontSize: 13, color: error ? "#c0392b" : "#777" }}>
            {error ?? (summary || "Tick the questions to assign.")}
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={onClose} style={buttonStyle}>{cancelLabel}</button>
            <button type="button" onClick={save} disabled={saving || !data || nothingToSave} style={{ ...primaryStyle, opacity: saving || !data || nothingToSave ? 0.4 : 1 }}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The button. `students` is who the work is for: one student, or a group's students.
 * `classSessionId` is optional and links the assignment to a class.
 */
export function AssignWorkButton({ students, label = "Assign work", small = false, classSessionId = null }) {
  const [open, setOpen] = useState(false);
  if (!students?.length) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={small ? { ...buttonStyle, fontSize: 12, padding: "3px 10px" } : buttonStyle}
      >
        <i className="ti ti-clipboard-plus" style={{ marginRight: 6 }} />
        {label}
      </button>
      {open && <AssignWindow students={students} classSessionId={classSessionId} onClose={() => setOpen(false)} />}
    </>
  );
}

export default AssignWorkButton;