// lib/tutor.js
// Server-only reads for the tutor view. Runs with the logged-in tutor's session,
// so row-level security limits results to that tutor's own students (admins see all).

import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getAllQuestions } from "@/lib/questions";
import quizzes from "@/data/quizzes";
import { getWorkbookIndex, placeQuestion, roleRank } from "@/lib/workbookIndex";
import amuniLesson3 from "@/data/amuni-lesson3";
import amuniLesson4 from "@/data/amuni-lesson4";
import amuniLesson5 from "@/data/amuni-lesson5";
import amuniLesson6 from "@/data/amuni-lesson6";
import trianglesAdvanced from "@/data/triangles-advanced";
import { redirect } from "next/navigation";

// Each DDCUS question's position in its lesson. Add new class lessons to this list.
const CLASSROOM_LESSONS = [amuniLesson3, amuniLesson4, amuniLesson5, amuniLesson6, trianglesAdvanced];
const classroomPosition = new Map();
for (const lesson of CLASSROOM_LESSONS) {
  lesson.problems.forEach((p, i) => {
    // answers are saved under the slug, or the name if a lesson has no slug
    for (const key of [lesson.slug, lesson.name]) {
      if (key) classroomPosition.set(`${key}::${p.id}`, i + 1);
    }
  });
}

const classroomTotals = new Map();
for (const lesson of CLASSROOM_LESSONS) {
  for (const key of [lesson.slug, lesson.name]) {
    if (key) classroomTotals.set(key, lesson.problems.length);
  }
}

/**
 * Supabase returns at most 1,000 rows per request. This asks for page after page until
 * everything has arrived. `makeQuery` must build a fresh, ordered query each time.
 */
export async function fetchAllRows(makeQuery, pageSize = 1000) {
  const out = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await makeQuery().range(from, from + pageSize - 1);
    if (error) { console.error("fetchAllRows:", error.message); break; }
    out.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  return out;
}

/** Distinct workbook + classroom questions in a set of "answered" rows. Used by My students and Classes. */
export function countQuestionsAttempted(rows) {
  return new Set(
    rows.filter((r) => r.context === "workbook" || r.context === "classroom").map((r) => r.question_id)
  ).size;
}

/** The logged-in user's profile, or null if not logged in. */
export async function getMyProfile() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, role, class_label")
    .eq("id", userId)
    .single();
  return data ?? null;
}

/** Tutors and admins only. Every page under /tutor must be gated. */
export async function requireTutor() {
  const me = await getMyProfile();
  if (!me) redirect("/login?next=/tutor");
  if (me.role !== "tutor" && me.role !== "admin") redirect("/");
  return me;
}

/** Quiz scores from student_roster_stats, in the shape the roster shows. */
function rosterQuizzes(items) {
  return (items ?? [])
    .map((z) => {
      const def = quizzes[z.quizId];
      const ids = def?.questionIds ?? z.questionIds;
      const right = new Set(z.correctIds);
      return {
        id: z.quizId,
        title: def?.title ?? z.quizId,
        total: ids.length,
        score: ids.filter((id) => right.has(id)).length,
        takenAt: z.takenAt,
      };
    })
    .sort((a, b) => new Date(b.takenAt) - new Date(a.takenAt));
}

/** Students this tutor can see, each with last activity and latest quiz scores. */
export async function getMyStudents(me) {
  const supabase = await createClient();
  const isAdmin = me.role === "admin";

  let studentQuery = supabase
    .from("profiles")
    .select("id, full_name, class_label, tutor_id")
    .eq("role", "student")
    .order("full_name");
  if (!isAdmin) studentQuery = studentQuery.eq("tutor_id", me.id);

  // All at once, so the wait is the slowest request rather than the sum of them.
  const [studentRes, tutorRes, groupRes, statsRes] = await Promise.all([
    studentQuery,
    isAdmin
      ? supabase.from("profiles").select("id, full_name, signup_code").in("role", ["tutor", "admin"])
      : { data: [] },
    supabase.from("groups").select("id, name, tutor_id, group_members(student_id)").order("name"),
    supabase.rpc("student_roster_stats", { p_tutor: isAdmin ? null : me.id }),
  ]);

  if (studentRes.error) { console.error("getMyStudents:", studentRes.error.message); return []; }
  if (groupRes.error) console.error("getMyStudents groups:", groupRes.error.message);
  if (statsRes.error) console.error("getMyStudents stats:", statsRes.error.message);

  const tutorName = {};
  for (const t of tutorRes.data ?? []) tutorName[t.id] = { name: t.full_name, code: t.signup_code };

  const groupsByStudent = {};
  for (const g of groupRes.data ?? []) {
    for (const m of g.group_members ?? []) {
      (groupsByStudent[m.student_id] ??= []).push({ id: g.id, name: g.name, tutor_id: g.tutor_id });
    }
  }

  const stats = new Map((statsRes.data ?? []).map((r) => [r.student_id, r]));

  return (studentRes.data ?? []).map((s) => {
    const st = stats.get(s.id);
    return {
      ...s,
      lastActive: st?.last_active ?? null,
      quizResults: rosterQuizzes(st?.quizzes),
      workbookAttempted: st?.attempted ?? 0,
      tutor: tutorName[s.tutor_id] ?? null,
      groups: (groupsByStudent[s.id] ?? []).filter((g) => g.tutor_id === s.tutor_id),
    };
  });
}

/** Everything the tutor page shows for one student. */
export async function getStudentReport(studentId) {
  const supabase = await createClient();
  const service = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // All at once. The profile read is the permission check (row-level security): if it
  // finds nothing, everything else is thrown away and never returned.
  const [studentRes, rows, windows, reviewRes, assignedRes] = await Promise.all([
    supabase.from("profiles").select("id, full_name, class_label").eq("id", studentId).single(),
    fetchAllRows(() =>
      supabase
        .from("events")
        .select("question_id, answer, correct, context, container_id, attempt_id, created_at")
        .eq("student_id", studentId)
        .eq("event_type", "answered")
        .order("created_at", { ascending: true })
    ),
    getClassWindows(studentId),
    supabase.from("question_reviews").select("question_id").eq("student_id", studentId),
    service
      .from("assigned_questions")
      .select("question_id, lesson_slug, assigned_at, due_date")
      .eq("student_id", studentId)
      .order("assigned_at", { ascending: true }),
  ]);

  const student = studentRes.data;
  if (!student) return null; // not found, or not one of this tutor's students (RLS)
  if (reviewRes.error) console.error("getStudentReport reviews:", reviewRes.error.message);
  if (assignedRes.error) console.error("getStudentReport assigned:", assignedRes.error.message);

  const reviewed = new Set((reviewRes.data ?? []).map((r) => r.question_id));
  const assignedRows = assignedRes.data;
  const overall = summarizeOverall(rows, reviewed);
  const assignments = summarizeAssignments(assignedRows ?? [], rows, reviewed);
  return {
    student,
    quizzes: summarizeQuizzes(rows, { withQuestions: true }),
    workbook: summarizeWorkbook(rows),
    classroom: summarizeClassroom(rows),
    overall: overall.topics,
    openWork: assignments.open,
    days: summarizeDays(rows, windows, overall.firstDone, reviewed, new Set((assignedRows ?? []).map((a) => a.question_id)), assignments.finished),
  };
}

// ── Which lesson a saved answer belongs to ───────────────────────────────
// Shared by the overall totals and the timeline so both name lessons the same way.

const COUNTED_ROLES = new Set(["PR", "AQ"]); // "done" counts in-class + additional practice only
const prettyId = (id) => String(id ?? "").replace(/[-_/]+/g, " ").replace(/([a-zA-Z])(\d)/g, "$1 $2");

// "Parabola / Equivalent Forms" under the heading "Parabola" reads as just "Equivalent Forms".
function lessonTitle(title, topic) {
  const t = String(title ?? "").replace(/-/g, " ");
  const prefix = `${topic} / `.toLowerCase();
  return t.toLowerCase().startsWith(prefix) ? t.slice(prefix.length) : t;
}

function lessonOf(r, q, totals, titles) {
  if (r.context === "workbook") {
    const place = placeQuestion(r.question_id, r.container_id);
    const slug = place?.slug ?? r.container_id ?? "other";
    return {
      key: `wb:${slug}`,
      topic: q?.topic ?? "Workbook",
      title: place?.title ?? titles[slug] ?? q?.subtopic ?? slug,
      total: totals[slug] ?? null,
      place,
      counted: COUNTED_ROLES.has(place?.role ?? q?.questionType),
    };
  }
  const total = classroomTotals.get(r.container_id) ?? null;
  return {
    key: `cr:${r.container_id}`,
    topic: "DDCUS",
    title: prettyId(r.container_id),
    total,
    place: null,
    counted: total == null || classroomPosition.has(`${r.container_id}::${r.question_id}`),
  };
}

function questionRow({ r, place, q }, source, reviewed, assignedIds = null) {
  return {
    id: r.question_id,
    assigned: !!assignedIds?.has(r.question_id), // was this question assigned as homework?
    source,
    problem: source === "classroom"
      ? classroomPosition.get(`${r.container_id}::${r.question_id}`) ?? null
      : place?.problem ?? q?.problem ?? null,
    type: place?.role ?? q?.questionType ?? null,
    order: place?.order ?? 0,
    answer: r.answer ?? null,
    correct: !!r.correct,
    reviewed: reviewed.has(r.question_id),
    at: r.created_at,
    atLabel: stamp(r.created_at),
    content: cardContent(q),
  };
}

function sortQuestions(questions, source) {
  if (source === "workbook") {
    return questions.sort(
      (x, y) => (x.problem ?? 0) - (y.problem ?? 0) || roleRank(x.type) - roleRank(y.type) || x.order - y.order
    );
  }
    // DDCUS: lesson order; questions no longer in the lesson go last
  const position = (x) => x.problem ?? Number.MAX_SAFE_INTEGER;
  return questions.sort((x, y) => position(x) - position(y) || new Date(x.at) - new Date(y.at));
}

/**
 * Assigned work, one entry per lesson, most recently assigned first:
 *   [{ key, topic, title, total, answered, correct, assignedLabel, dueLabel, overdue,
 *      questions: [{ ...question row, answered: true|false }] }]
 * A question counts as answered once the student has answered it anywhere (workbook or
 * class), even before it was assigned; the latest answer is the one shown.
 */
function summarizeAssigned(assignedRows, rows, reviewed = new Set()) {
  if (!assignedRows.length) return [];
  const meta = new Map(getAllQuestions().map((q) => [q.id, q]));
  const { titles } = getWorkbookIndex();

  const latest = new Map();
  for (const r of rows) {
    if (r.context === "workbook" || r.context === "classroom") latest.set(r.question_id, r); // later rows win
  }

  // due dates are plain days ("2026-12-12"), due by the end of that day, Eastern time
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const dueLabel = (ymd) => shortDay(Date.parse(`${ymd}T12:00:00Z`));

  const lessons = new Map();
  for (const a of assignedRows) {
    const q = meta.get(a.question_id);
    const place = placeQuestion(a.question_id, a.lesson_slug);
    const slug = place?.slug ?? a.lesson_slug ?? "other";
    const topic = q?.topic ?? "Workbook";
    if (!lessons.has(slug)) {
      lessons.set(slug, {
        key: `as:${slug}`,
        topic,
        title: lessonTitle(place?.title ?? titles[slug] ?? slug, topic),
        lastAssigned: a.assigned_at,
        questions: [],
      });
    }
    const l = lessons.get(slug);
    if (a.assigned_at > l.lastAssigned) l.lastAssigned = a.assigned_at;

    const r = latest.get(a.question_id);
    const dueOn = a.due_date ?? null;
    l.questions.push(
      r
        ? { ...questionRow({ r, place, q }, "workbook", reviewed), answered: true, due: dueOn, overdue: false }
        : {
            due: dueOn,
            overdue: !!dueOn && dueOn < today,
            id: a.question_id,
            source: "workbook",
            problem: place?.problem ?? q?.problem ?? null,
            type: place?.role ?? q?.questionType ?? null,
            order: place?.order ?? 0,
            answer: null,
            correct: false,
            answered: false,
            reviewed: false,
            at: null,
            atLabel: null,
            content: cardContent(q),
          }
    );
  }

  return [...lessons.values()]
    .sort((a, b) => (a.lastAssigned < b.lastAssigned ? 1 : a.lastAssigned > b.lastAssigned ? -1 : 0))
    .map((l) => {
      const questions = sortQuestions(l.questions, "workbook");
      const answered = questions.filter((x) => x.answered);
      return {
        key: l.key,
        topic: l.topic,
        title: l.title,
        total: questions.length,
        answered: answered.length,
        correct: answered.filter((x) => x.correct).length,
        assignedLabel: shortDay(new Date(l.lastAssigned).getTime()),
        // soonest due date among unanswered questions; if all are answered, the latest one set
        dueLabel: (() => {
          const open = questions.filter((x) => !x.answered && x.due).map((x) => x.due).sort();
          const any = questions.filter((x) => x.due).map((x) => x.due).sort();
          const pick = open[0] ?? any.at(-1) ?? null;
          return pick ? dueLabel(pick) : null;
        })(),
        overdue: questions.filter((x) => x.overdue).length,
        questions,
      };
    });
}

/**
 * Overall progress per lesson, across all time (latest answer per question):
 *   topics:    [{ name, lessons: [{ key, title, total, done, correct, answered, questions }] }]
 *              done / correct count in-class + additional practice only, to match `total`.
 *   firstDone: Map<lessonKey, [times a counted question was first answered]> — lets the
 *              timeline say how far along the student was at each point.
 */
function summarizeOverall(rows, reviewed = new Set()) {
  const meta = new Map(getAllQuestions().map((q) => [q.id, q]));
  const { totals, titles } = getWorkbookIndex();
  const lessons = new Map();

  for (const r of rows) {
    if (r.context !== "workbook" && r.context !== "classroom") continue;
    const q = meta.get(r.question_id);
    const info = lessonOf(r, q, totals, titles);
    if (!lessons.has(info.key)) {
      lessons.set(info.key, { ...info, source: r.context, latest: new Map(), first: new Map(), lastAt: 0 });
    }
    const l = lessons.get(info.key);
    const t = new Date(r.created_at).getTime();
    if (info.counted && !l.first.has(r.question_id)) l.first.set(r.question_id, t);
    l.latest.set(r.question_id, { r, place: info.place, q, counted: info.counted }); // later rows win
    l.lastAt = Math.max(l.lastAt, t);
  }

  const firstDone = new Map();
  const topics = new Map();
  for (const l of lessons.values()) {
    firstDone.set(l.key, [...l.first.values()]);
    const entries = [...l.latest.values()];
    // Answers saved under question ids that are no longer in any workbook or the bank
    // (renamed or removed ids) can't be matched to a lesson, so leave them out of the totals.
    if (l.source === "workbook" && !entries.some((e) => e.place || e.q)) continue;
    const counted = entries.filter((e) => e.counted);
    const questions = sortQuestions(entries.map((e) => questionRow(e, l.source, reviewed)), l.source);
    if (!topics.has(l.topic)) topics.set(l.topic, { name: l.topic, lessons: [], lastAt: 0 });
    const topic = topics.get(l.topic);
    topic.lastAt = Math.max(topic.lastAt, l.lastAt);
    topic.lessons.push({
      key: l.key,
      title: lessonTitle(l.title, l.topic),
      total: l.total,
      done: counted.length,
      correct: counted.filter((e) => e.r.correct).length,
      answered: entries.length,
      lastAt: l.lastAt,
      questions,
    });
  }

  const sorted = [...topics.values()].sort((a, b) => b.lastAt - a.lastAt);
  for (const t of sorted) t.lessons.sort((a, b) => b.lastAt - a.lastAt);
  return { topics: sorted, firstDone };
}

// ── In class vs independent ──────────────────────────────────────────────
// A tutor presses Start class / End class (lib/classSession.js). Each class a student was
// in gives a time window; work answered inside a window is "in class", everything after
// the student's first recorded class is "independent", and anything older is "earlier work"
// (no classes were being recorded yet, so it can't be sorted).

const TZ = "America/New_York"; // server runs in UTC; show Eastern time
const AUTO_END_MS = 4 * 60 * 60 * 1000; // keep in step with lib/classSession.js
const fmt = (ms, opts) => new Date(ms).toLocaleString("en-US", { timeZone: TZ, ...opts }).replace(/\u202f/g, " ");
const shortDay = (ms) => fmt(ms, { month: "short", day: "numeric" });
const longDay = (ms) => fmt(ms, { weekday: "short", month: "short", day: "numeric" }).replace(",", "");
const clock = (ms) => fmt(ms, { hour: "numeric", minute: "2-digit" });
const stamp = (iso) => fmt(new Date(iso).getTime(), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/**
 * The classes this student was in, oldest first: [{ id, start, end, running }] (times in ms).
 * Read with the service-role key so a student's classes with a previous tutor still count;
 * the caller has already checked that the viewer is allowed to see this student.
 */
async function getClassWindows(studentId) {
  const db = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db
    .from("class_session_students")
    .select("joined_at, left_at, class_sessions(id, started_at, ended_at)")
    .eq("student_id", studentId);
  if (error) { console.error("getClassWindows:", error.message); return []; }

  const now = Date.now();
  return (data ?? [])
    .filter((m) => m.class_sessions)
    .map((m) => {
      const s = m.class_sessions;
      const sessionStart = new Date(s.started_at).getTime();
      const running = !s.ended_at && now - sessionStart <= AUTO_END_MS;
      const sessionEnd = s.ended_at ? new Date(s.ended_at).getTime() : Math.min(now, sessionStart + AUTO_END_MS);
      return {
        id: s.id,
        start: new Date(m.joined_at).getTime(),
        end: m.left_at ? new Date(m.left_at).getTime() : sessionEnd,
        running: running && !m.left_at,
      };
    })
    .sort((a, b) => a.start - b.start);
}

function classTitle(w) {
  let from = clock(w.start);
  const to = w.running ? "now" : clock(w.end);
  if (!w.running && from.slice(-2) === to.slice(-2)) from = from.slice(0, -3); // "4:00 – 4:52 PM"
  return `${longDay(w.start)} · ${from} – ${to}`;
}

/**
 * All of a student's work as a timeline, newest first. Each block is one class, or the
 * stretch of independent work between two classes, or "Earlier work". Inside a block:
 * topic → lesson → questions (latest answer per question within that block), then any
 * quizzes taken in that stretch (every attempt appears in the block where it was taken).
 * Classroom-lesson (DDCUS) answers always count as in class, even with no class started.
 */
function summarizeTimeline(rows, windows, firstDone = new Map(), reviewed = new Set(), assignedIds = new Set()) {
  const meta = new Map(getAllQuestions().map((q) => [q.id, q]));
  const { totals, titles } = getWorkbookIndex();
  const now = Date.now();
  const blocks = new Map();
  const blockFor = (key, make) => {
    if (!blocks.has(key)) blocks.set(key, { key, rows: [], attempts: [], last: -Infinity, ...make() });
    return blocks.get(key);
  };

  // The block a piece of work done at time `t` belongs to.
  const blockAt = (t, context) => {
    const inside = windows.find((w) => t >= w.start && t <= w.end);
    if (inside) {
      return blockFor(`class:${inside.id}`, () => ({ kind: "class", title: classTitle(inside), sort: inside.start }));
    }
    if (context === "classroom") {
      return blockFor(`day:${longDay(t)}:${new Date(t).getUTCFullYear()}`, () => ({ kind: "class", title: longDay(t), sort: t }));
    }
    if (!windows.length || t < windows[0].start) {
      return blockFor("earlier", () => ({ kind: "earlier", title: "Earlier work", sort: -Infinity }));
    }
    let i = 0;
    while (i + 1 < windows.length && windows[i + 1].start <= t) i += 1;
    const prev = windows[i];
    const next = windows[i + 1];
    return blockFor(`gap:${prev.id}`, () => {
      const from = shortDay(prev.end);
      const to = next ? shortDay(next.start) : "today";
      const title = !next && from === shortDay(now) ? "Today" : from === to ? from : `${from} – ${to}`;
      return { kind: "independent", title, sort: prev.end };
    });
  };

  for (const r of rows) {
    if (r.context !== "workbook" && r.context !== "classroom") continue;
    const t = new Date(r.created_at).getTime();
    const block = blockAt(t, r.context);
    block.rows.push(r);
    block.last = Math.max(block.last, t); // most recent work in this block
  }

  // Quizzes: one entry per attempt, placed by when that attempt was finished.
  const byQuiz = groupBy(rows.filter((r) => r.context === "quiz"), (r) => r.container_id);
  for (const [quizId, qRows] of Object.entries(byQuiz)) {
    const byAttempt = groupBy(qRows, (r) => r.attempt_id ?? "legacy");
    for (const [attemptId, aRows] of Object.entries(byAttempt)) {
      const takenAt = aRows.at(-1).created_at;
      const t = new Date(takenAt).getTime();
      const block = blockAt(t, "quiz");
      block.attempts.push({ quizId, attemptId, takenAt, rows: aRows });
      block.last = Math.max(block.last, t);
    }
  }

  return [...blocks.values()]
    .sort((a, b) => (a.kind === "earlier") - (b.kind === "earlier") || b.last - a.last || b.sort - a.sort)
    .map((block) => {
      const lessons = new Map();
      for (const r of block.rows) {
        const q = meta.get(r.question_id);
        const info = lessonOf(r, q, totals, titles);
        if (!lessons.has(info.key)) {
          lessons.set(info.key, { ...info, source: r.context, latest: new Map(), lastAt: 0 });
        }
        const lesson = lessons.get(info.key);
        lesson.latest.set(r.question_id, { r, place: info.place, q }); // later rows win
        lesson.lastAt = Math.max(lesson.lastAt, new Date(r.created_at).getTime());
      }

      const topics = new Map();
      for (const l of lessons.values()) {
        const questions = sortQuestions(
          [...l.latest.values()].map((e) => questionRow(e, l.source, reviewed, assignedIds)),
          l.source
        );
        // how far through the lesson the student was by the end of this block
        const firsts = firstDone.get(l.key);
        const doneOverall = firsts ? firsts.filter((t) => t <= l.lastAt).length : null;
        if (!topics.has(l.topic)) topics.set(l.topic, { name: l.topic, lessons: [], lastAt: 0 });
        const topic = topics.get(l.topic);
        topic.lastAt = Math.max(topic.lastAt, l.lastAt);
        topic.lessons.push({
          key: l.key,
          title: lessonTitle(l.title, l.topic),
          attempted: questions.length,
          correct: questions.filter((x) => x.correct).length,
          assignedCount: questions.filter((x) => x.assigned).length,
          total: l.total,
          doneOverall,
          lastAt: l.lastAt,
          questions,
        });
      }
      // newest first inside the block too
      const sortedTopics = [...topics.values()].sort((x, y) => y.lastAt - x.lastAt);
      for (const t of sortedTopics) t.lessons.sort((x, y) => y.lastAt - x.lastAt);

      const blockQuizzes = block.attempts
        .sort((a, b) => new Date(b.takenAt) - new Date(a.takenAt))
        .map((a) => {
          const latestPerQuestion = {};
          for (const r of a.rows) latestPerQuestion[r.question_id] = r; // later rows win
          const def = quizzes[a.quizId];
          const order = def?.questionIds ?? Object.keys(latestPerQuestion);
          const questions = order.map((qid) => {
            const r = latestPerQuestion[qid];
            return {
              id: qid,
              answered: !!r,
              answer: r?.answer ?? null,
              correct: r?.correct ?? false,
              content: cardContent(meta.get(qid)),
            };
          });
          return {
            key: `${a.quizId}:${a.attemptId}`,
            title: def?.title ?? a.quizId,
            total: order.length,
            score: questions.filter((x) => x.correct).length,
            takenLabel: stamp(a.takenAt),
            questions,
          };
        });

      return {
        key: block.key,
        kind: block.kind,
        title: block.title,
        topics: sortedTopics,
        quizzes: blockQuizzes,
      };
    });
}
// ── Student page: open assignments, and work by day ──────────────────────

const dayKey = (time) => new Date(time).toLocaleDateString("en-CA", { timeZone: TZ }); // "2026-12-21"

/**
 * Assigned work, one set per lesson and due date.
 *   open:     sets with unanswered questions, overdue first, then most recently assigned
 *   finished: Map<time the last question was first answered, [{ text, late }]>
 */
function summarizeAssignments(assignedRows, rows, reviewed) {
  const meta = new Map(getAllQuestions().map((q) => [q.id, q]));
  const { titles } = getWorkbookIndex();
  const today = dayKey(Date.now());
  const dayLabel = (ymd) => shortDay(Date.parse(`${ymd}T12:00:00Z`));

  const first = new Map();
  const latest = new Map();
  for (const r of rows) {
    if (r.context !== "workbook" && r.context !== "classroom") continue;
    if (!first.has(r.question_id)) first.set(r.question_id, new Date(r.created_at).getTime());
    latest.set(r.question_id, r); // later rows win
  }

  const sets = new Map();
  for (const a of assignedRows) {
    const q = meta.get(a.question_id);
    const place = placeQuestion(a.question_id, a.lesson_slug);
    const slug = place?.slug ?? a.lesson_slug ?? "other";
    const due = a.due_date ?? null;
    const key = `${slug}|${due ?? `none-${dayKey(a.assigned_at)}`}`;
    if (!sets.has(key)) {
      const topic = q?.topic ?? "Workbook";
      const title = lessonTitle(place?.title ?? titles[slug] ?? slug, topic);
      sets.set(key, { key, topic, title, due, assignedAt: a.assigned_at, questions: new Map() });
    }
    const set = sets.get(key);
    if (a.assigned_at > set.assignedAt) set.assignedAt = a.assigned_at;

    const r = latest.get(a.question_id);
    set.questions.set(
      a.question_id,
      r
        ? { ...questionRow({ r, place, q }, "workbook", reviewed), answered: true }
        : {
            id: a.question_id,
            source: "workbook",
            problem: place?.problem ?? q?.problem ?? null,
            type: place?.role ?? q?.questionType ?? null,
            order: place?.order ?? 0,
            answer: null,
            correct: false,
            answered: false,
            reviewed: reviewed.has(a.question_id),
            atLabel: null,
            content: cardContent(q),
          }
    );
  }

  const open = [];
  const finished = new Map();
  for (const set of sets.values()) {
    const questions = sortQuestions([...set.questions.values()], "workbook");
    const left = questions.filter((x) => !x.answered).length;
    if (left === 0) {
      const at = Math.max(...questions.map((x) => first.get(x.id)));
      const late = !!set.due && dayKey(at) > set.due;
      const text = set.due
        ? `Finished ${late ? "late" : "on time"}, due ${dayLabel(set.due)}`
        : "Assignment finished";
      if (!finished.has(at)) finished.set(at, []);
      finished.get(at).push({ text, late });
      continue;
    }
    open.push({
      key: set.key,
      topic: set.topic,
      title: set.title,
      total: questions.length,
      left,
      overdue: !!set.due && set.due < today,
      assignedAt: set.assignedAt,
      assignedLabel: shortDay(new Date(set.assignedAt).getTime()),
      dueLabel: set.due ? dayLabel(set.due) : null,
      questions,
    });
  }
  open.sort((a, b) => b.overdue - a.overdue || new Date(b.assignedAt) - new Date(a.assignedAt));
  return { open, finished };
}

/** A student's lessons and quizzes, one entry per day (Eastern time), newest first. */
function summarizeDays(rows, windows, firstDone, reviewed, assignedIds, finished) {
  const meta = new Map(getAllQuestions().map((q) => [q.id, q]));
  const { totals, titles } = getWorkbookIndex();
  const days = new Map();

  const dayFor = (t) => {
    const key = dayKey(t);
    if (!days.has(key)) {
      const classes = windows
        .filter((w) => dayKey(w.start) === key)
        .map((w) => `${clock(w.start)} – ${w.running ? "now" : clock(w.end)}`);
      days.set(key, { key, title: longDay(t), classes, lessons: new Map(), quizzes: [] });
    }
    return days.get(key);
  };

  // "earlier" = before this student's first recorded class, so it can't be sorted
  const kindOf = (t, context) => {
    if (context === "classroom" || windows.some((w) => t >= w.start && t <= w.end)) return "class";
    return !windows.length || t < windows[0].start ? "earlier" : "independent";
  };

  for (const r of rows) {
    if (r.context !== "workbook" && r.context !== "classroom") continue;
    const t = new Date(r.created_at).getTime();
    const q = meta.get(r.question_id);
    const info = lessonOf(r, q, totals, titles);
    const kind = kindOf(t, r.context);
    const day = dayFor(t);
    const key = `${kind}:${info.key}`;
    if (!day.lessons.has(key)) {
      day.lessons.set(key, { key, kind, info, source: r.context, latest: new Map(), times: new Set(), lastAt: 0 });
    }
    const l = day.lessons.get(key);
    l.latest.set(r.question_id, { r, place: info.place, q }); // later rows win
    l.times.add(t);
    l.lastAt = Math.max(l.lastAt, t);
  }

  // every quiz attempt, on the day it was finished
  const attempts = groupBy(
    rows.filter((r) => r.context === "quiz"),
    (r) => `${r.container_id}::${r.attempt_id ?? "legacy"}`
  );
  for (const [key, aRows] of Object.entries(attempts)) {
    const quizId = aRows[0].container_id;
    const takenAt = aRows.at(-1).created_at;
    const t = new Date(takenAt).getTime();
    const answers = {};
    for (const r of aRows) answers[r.question_id] = r; // later rows win
    const ids = quizzes[quizId]?.questionIds ?? Object.keys(answers);
    const questions = ids.map((id, i) => ({
      id,
      source: "quiz",
      problem: i + 1,
      answered: !!answers[id],
      answer: answers[id]?.answer ?? null,
      correct: !!answers[id]?.correct,
      reviewed: reviewed.has(id),
      atLabel: null,
      content: cardContent(meta.get(id)),
    }));
    dayFor(t).quizzes.push({
      key: `quiz:${key}`,
      kind: kindOf(t, "quiz"),
      topic: "Quiz",
      title: quizzes[quizId]?.title ?? quizId,
      total: null,
      done: 0,
      added: 0,
      assigned: false,
      notes: [],
      takenLabel: clock(t),
      lastAt: t,
      questions,
    });
  }

  return [...days.values()]
    .sort((a, b) => (a.key < b.key ? 1 : -1))
    .map((day) => {
      const lessons = [...day.lessons.values()].map((l) => {
        const firsts = firstDone.get(l.info.key) ?? [];
        const questions = sortQuestions(
          [...l.latest.values()].map((e) => questionRow(e, l.source, reviewed, assignedIds)),
          l.source
        );
        return {
          key: l.key,
          kind: l.kind,
          topic: l.info.topic,
          title: lessonTitle(l.info.title, l.info.topic),
          total: l.info.total,
          done: firsts.filter((t) => t <= l.lastAt).length, // so far, by the end of this work
          added: firsts.filter((t) => l.times.has(t)).length, // answered for the first time here
          assigned: questions.some((x) => x.assigned),
          notes: [...l.times].flatMap((t) => finished.get(t) ?? []),
          takenLabel: null,
          lastAt: l.lastAt,
          questions,
        };
      });
      return {
        key: day.key,
        title: day.title,
        classes: day.classes,
        lessons: [...lessons, ...day.quizzes].sort((a, b) => b.lastAt - a.lastAt),
      };
    });
}

// ── helpers ──────────────────────────────────────────────────────────────

function groupBy(list, keyFn) {
  const out = {};
  for (const item of list) (out[keyFn(item)] ??= []).push(item);
  return out;
}

/** Bank entry → what QuestionCard needs (null if the id isn't in the bank). */
function cardContent(q) {
  if (!q) return null;
  return {
    id: q.id,
    problem: q.text,
    graph: q.graph ?? null,
    graphChoices: q.graphChoices ?? null,
    answer: q.answer,
    kind: q.text?.includes("mc-choice") ? "mc" : "writein",
  };
}

/**
 * Per quiz: the LATEST attempt only (last click wins per question).
 * Rows with no attempt_id (logged before attempts existed) are treated as one attempt per quiz.
 */
function summarizeQuizzes(rows, { withQuestions = false } = {}) {
  const quizRows = rows.filter((r) => r.context === "quiz");
  const byQuiz = groupBy(quizRows, (r) => r.container_id);

  return Object.entries(byQuiz).map(([quizId, qRows]) => {
    const byAttempt = groupBy(qRows, (r) => r.attempt_id ?? "legacy");
    // latest attempt = the one whose last row is newest
    const attempts = Object.entries(byAttempt).sort(
      (a, b) => new Date(a[1].at(-1).created_at) - new Date(b[1].at(-1).created_at)
    );
    const [, latest] = attempts.at(-1);

    const latestPerQuestion = {};
    for (const r of latest) latestPerQuestion[r.question_id] = r; // later rows win

    const def = quizzes[quizId];
    const order = def?.questionIds ?? Object.keys(latestPerQuestion);
    const meta = withQuestions ? new Map(getAllQuestions().map((q) => [q.id, q])) : null;
    const questions = order.map((qid) => {
      const r = latestPerQuestion[qid];
      return {
        id: qid,
        answered: !!r,
        answer: r?.answer ?? null,
        correct: r?.correct ?? false,
        content: withQuestions ? cardContent(meta.get(qid)) : undefined,
      };
    });

    const summary = {
      id: quizId,
      title: def?.title ?? quizId,
      total: order.length,
      score: questions.filter((q) => q.correct).length,
      takenAt: latest.at(-1).created_at,
      attemptCount: attempts.length,
    };
    return withQuestions ? { ...summary, questions } : summary;
  }).sort((a, b) => new Date(b.takenAt) - new Date(a.takenAt));
}

/**
 * Workbook work grouped by workbook (the subtopic file the student was in), with each
 * question labeled by its position THERE — not by the bank's original problem number.
 * Latest answer per question.
 */
function summarizeWorkbook(rows) {
  const meta = new Map(getAllQuestions().map((q) => [q.id, q]));
  const { totals, titles } = getWorkbookIndex();
  const wbRows = rows.filter((r) => r.context === "workbook");

   // latest row per (workbook, question) — old and new container names for the same
  // workbook collapse together here, so a question appears once per workbook.
  const latest = {};
  for (const r of wbRows) {
    const place = placeQuestion(r.question_id, r.container_id);
    const slug = place?.slug ?? r.container_id ?? "other";
    latest[`${slug}::${r.question_id}`] = { r, place, slug };
  }

  const byWorkbook = {};
  for (const { r, place, slug } of Object.values(latest)) {
    const q = meta.get(r.question_id);
    const title = place?.title ?? titles[slug] ?? (q ? `${q.topic} / ${q.subtopic}` : slug);

    const bucket = (byWorkbook[slug] ??= { slug, subtopic: title, attempted: 0, correct: 0, lastActive: null, questions: [] });
    bucket.attempted += 1;
    if (r.correct) bucket.correct += 1;
    if (!bucket.lastActive || r.created_at > bucket.lastActive) bucket.lastActive = r.created_at;
    bucket.questions.push({
      id: r.question_id,
      problem: place?.problem ?? q?.problem ?? null,
      type: place?.role ?? q?.questionType ?? null,
      order: place?.order ?? 0,
      answer: r.answer ?? null,
      correct: !!r.correct,
      at: r.created_at,
      content: cardContent(q),
    });
  }

  return Object.values(byWorkbook)
    .map((b) => ({
      ...b,
      total: totals[b.slug] ?? b.attempted,
      questions: b.questions.sort(
        (x, y) => (x.problem ?? 0) - (y.problem ?? 0) || roleRank(x.type) - roleRank(y.type) || x.order - y.order
      ),
    }))
    .sort((a, b) => new Date(b.lastActive) - new Date(a.lastActive));
}

/** The logged-in user's own report (student "My progress" page). */
export async function getMyReport() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  return getStudentReport(user.id);
}

/**
 * Classroom work grouped by lesson (the container id), latest answer per question,
 * in the order the student answered them.
 */
function summarizeClassroom(rows) {
  const meta = new Map(getAllQuestions().map((q) => [q.id, q]));
  const crRows = rows.filter((r) => r.context === "classroom");

  const byLesson = groupBy(crRows, (r) => r.container_id);

  return Object.entries(byLesson).map(([lessonId, lRows]) => {
    const latestPerQuestion = {};
    for (const r of lRows) latestPerQuestion[r.question_id] = r; // later rows win

    const questions = Object.values(latestPerQuestion)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
      .map((r) => {
        const q = meta.get(r.question_id);
        return {
          id: r.question_id,
          problem: q?.problem ?? null,
          type: q?.questionType ?? null,
          answer: r.answer ?? null,
          correct: !!r.correct,
          at: r.created_at,
          content: cardContent(q),
        };
      });

    return {
      lesson: lessonId,
      attempted: questions.length,
      correct: questions.filter((q) => q.correct).length,
      lastActive: lRows.at(-1).created_at,
      questions,
    };
  }).sort((a, b) => new Date(b.lastActive) - new Date(a.lastActive));
}