"use server";

// lib/assignments.js
// Assigned work ("homework"). A tutor or admin hand-picks questions for one student or
// several; each pick is saved per student in the `assigned_questions` table, so a
// student's assigned work stays with them if they change groups.
//
// Everything here runs on the server with the SERVICE ROLE key, after checking who is
// signed in. A tutor can only assign to their own students; an admin can assign to anyone.

import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import workbooks from "@/data/workbooks";
import { getAllQuestions } from "@/lib/questions";
import { placeQuestion } from "@/lib/workbookIndex";
import { PARABOLA_MENU } from "@/data/lessonMenu";

const service = () =>
  createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const fail = (error) => ({ ok: false, error });

/** The signed-in tutor/admin, or null for students and signed-out visitors. */
async function getTeacher(db) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await db.from("profiles").select("id, full_name, role").eq("id", user.id).maybeSingle();
  return data && (data.role === "tutor" || data.role === "admin") ? data : null;
}

/** The students from `ids` this teacher may assign to: [{ id, name }]. */
async function allowedStudents(db, me, ids) {
  if (!ids.length) return [];
  let query = db.from("profiles").select("id, full_name").in("id", ids).eq("role", "student").order("full_name");
  if (me.role !== "admin") query = query.eq("tutor_id", me.id);
  const { data, error } = await query;
  if (error) { console.error("assignments students:", error.message); return []; }
  return (data ?? []).map((s) => ({ id: s.id, name: s.full_name || "Unnamed" }));
}

/** Supabase returns at most 1,000 rows per request; keep asking until everything has arrived. */
async function fetchAll(makeQuery, pageSize = 1000) {
  const out = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await makeQuery().range(from, from + pageSize - 1);
    if (error) { console.error("assignments fetch:", error.message); break; }
    out.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  return out;
}

/**
 * Every question a tutor can assign, lesson by lesson:
 *   [{ slug, topic, title, problems: [{ problem, questions: [{ id, role, n }] }] }]
 * role is "PR" (in-class practice) or "AQ" (additional practice); n is its number
 * within that section of the problem.
 */
function buildLessons() {
  const lessons = [];
  for (const [slug, wb] of Object.entries(workbooks)) {
    const problems = [];
    (wb.workedProblems || []).forEach((p, i) => {
      const questions = [];
      (p.practice || []).forEach((q, j) => q.id && questions.push({ id: q.id, role: "PR", n: j + 1 }));
      (p.additionalPractice || []).forEach((q, j) => q.id && questions.push({ id: q.id, role: "AQ", n: j + 1 }));
      if (questions.length) problems.push({ problem: i + 1, questions });
    });
    if (problems.length) {
      lessons.push({ slug, topic: wb.name || "Workbook", title: wb.lesson || wb.name || slug, problems });
    }
  }
  return lessons;
}

/**
 * Everything the Assign work window needs for these students:
 *   { ok, students: [{ id, name }], lessons,
 *     answered: { [studentId]: [questionId] },   // already answered in a workbook or class
 *     assigned: { [studentId]: [questionId] },   // already assigned
 *     covered:  [{ slug, problems: [n] }] }      // what these students worked on in the class
 *                                                //   (only when classSessionId is given)
 */
export async function getAssignPicker(studentIds, classSessionId = null) {
  const db = service();
  const me = await getTeacher(db);
  if (!me) return fail("Only tutors can assign work.");

  const ids = [...new Set((studentIds ?? []).map(String))];
  const students = await allowedStudents(db, me, ids);
  if (!students.length) return fail("No students to assign to.");
  const allowedIds = students.map((s) => s.id);

  const [answeredRows, assignedRows] = await Promise.all([
    fetchAll(() =>
      db.from("events")
        .select("student_id, question_id")
        .in("student_id", allowedIds)
        .eq("event_type", "answered")
        .in("context", ["workbook", "classroom"])
        .order("created_at", { ascending: true })
    ),
    fetchAll(() =>
      db.from("assigned_questions")
        .select("student_id, question_id, due_date")
        .in("student_id", allowedIds)
        .order("assigned_at", { ascending: true })
    ),
  ]);

  const collect = (rows) => {
    const sets = {};
    for (const id of allowedIds) sets[id] = new Set();
    for (const r of rows) sets[r.student_id]?.add(r.question_id);
    return Object.fromEntries(Object.entries(sets).map(([id, set]) => [id, [...set]]));
  };

  const due = {};
  for (const r of assignedRows) {
    if (r.due_date) (due[r.student_id] ??= {})[r.question_id] = r.due_date;
  }

  // The lessons and problems these students opened or answered during the class, so the
  // window can put them first.
  const covered = [];
  if (classSessionId) {
    const { data: session } = await db
      .from("class_sessions")
      .select("id, tutor_id, started_at, ended_at")
      .eq("id", classSessionId)
      .maybeSingle();
    if (session && (me.role === "admin" || session.tutor_id === me.id)) {
      const until = session.ended_at ?? new Date().toISOString();
      const classRows = await fetchAll(() =>
        db.from("events")
          .select("question_id, container_id")
          .in("student_id", allowedIds)
          .eq("context", "workbook")
          .gte("created_at", session.started_at)
          .lte("created_at", until)
          .order("created_at", { ascending: true })
      );
      const bySlug = new Map();
      for (const r of classRows) {
        const place = placeQuestion(r.question_id, r.container_id);
        if (!place) continue;
        if (!bySlug.has(place.slug)) bySlug.set(place.slug, new Set());
        bySlug.get(place.slug).add(place.problem);
      }
      for (const [slug, problems] of bySlug) covered.push({ slug, problems: [...problems].sort((a, b) => a - b) });
    }
  }

  return {
    ok: true,
    students,
    lessons: buildLessons(),
    answered: collect(answeredRows),
    assigned: collect(assignedRows),
    due, // { [studentId]: { [questionId]: "YYYY-MM-DD" } } for assigned questions with a due date
    covered,
  };
}

/**
 * Save changes from the Assign work window.
 *   add:    [{ id, slug }]  questions to assign to every student in studentIds
 *   remove: [id]            questions to un-assign from every student in studentIds
 *   dueDate: "YYYY-MM-DD" or null — the day the newly assigned questions are due (by the
 *            end of that day). With updateExisting, the same date (or no date) is also
 *            put on everything already assigned to these students.
 */
export async function saveAssignments({
  studentIds, add = [], remove = [], classSessionId = null, dueDate = null, updateExisting = false,
}) {
  const db = service();
  const me = await getTeacher(db);
  if (!me) return fail("Only tutors can assign work.");

  const ids = [...new Set((studentIds ?? []).map(String))];
  if (!ids.length) return fail("Pick at least one student.");
  const students = await allowedStudents(db, me, ids);
  if (students.length !== ids.length) {
    return fail("Some of those students aren't yours any more. Refresh the page and try again.");
  }

  const dueOn = typeof dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : null;
  if (dueDate && !dueOn) return fail("That due date isn't a valid date.");

  // only real, assignable question ids
  const valid = new Map();
  for (const l of buildLessons()) for (const p of l.problems) for (const q of p.questions) valid.set(q.id, l.slug);
  const toAdd = [...new Set(add.map((a) => String(a?.id)))].filter((id) => valid.has(id));
  const toRemove = [...new Set(remove.map(String))];

  if (toRemove.length) {
    const { error } = await db
      .from("assigned_questions").delete().in("student_id", ids).in("question_id", toRemove);
    if (error) { console.error("saveAssignments remove:", error.message); return fail("Couldn't save. Try again."); }
  }

  if (toAdd.length) {
    const rows = [];
    for (const student_id of ids) {
      for (const question_id of toAdd) {
        rows.push({
          student_id,
          question_id,
          lesson_slug: valid.get(question_id),
          assigned_by: me.id,
          class_session_id: classSessionId,
          due_date: dueOn,
        });
      }
    }
    // a question already assigned to a student is left as it is
    const { error } = await db
      .from("assigned_questions")
      .upsert(rows, { onConflict: "student_id,question_id", ignoreDuplicates: true });
    if (error) {
      console.error("saveAssignments add:", error.message);
      return fail("Couldn't save. Check that the assigned questions SQL has been run in Supabase.");
    }
  }

  if (updateExisting) {
    const { error } = await db.from("assigned_questions").update({ due_date: dueOn }).in("student_id", ids);
    if (error) {
      console.error("saveAssignments due date:", error.message);
      return fail("Couldn't update the due date. Check that the due date SQL has been run in Supabase.");
    }
  }

  return { ok: true, added: toAdd.length, removed: toRemove.length };
}

/** One question's content, for previewing it in the Assign work window. */
export async function getQuestionPreview(questionId) {
  const db = service();
  const me = await getTeacher(db);
  if (!me) return fail("Only tutors can preview questions.");

  const q = getAllQuestions().find((x) => x.id === questionId);
  if (!q) return fail("That question isn't in the question bank.");
  return {
    ok: true,
    content: {
      id: q.id,
      problem: q.text,
      graph: q.graph ?? null,
      graphChoices: q.graphChoices ?? null,
      answer: q.answer,
      kind: q.text?.includes("mc-choice") ? "mc" : "writein",
    },
  };
}

// ── The student's to-do list ─────────────────────────────────────────────

/** The page address of a lesson, found from the menu in data/lessonMenu.js. */
function lessonHref(slug, wb) {
  const items = PARABOLA_MENU.flatMap((g) => g.items).filter((it) => it.kind !== "quiz");
  const bySlug = items.find((it) => it.href.split("/").pop() === slug);
  if (bySlug) return bySlug.href;
  const name = String(wb?.lesson || "").trim().toLowerCase();
  const byTitle = name ? items.find((it) => it.title.trim().toLowerCase() === name) : null;
  return byTitle?.href ?? null;
}

/**
 * The signed-in student's assigned work, one item per lesson, oldest assignment first:
 *   { ok, items: [{ slug, topic, title, href, total, done, due,
 *                   next: { questionId, problem } | null,
 *                   questions: [{ id, problem, role, n, done }] }] }
 * A question counts as done once the student has answered it (right or wrong), in a
 * workbook or a class, even if that was before it was assigned. `next` is the first
 * assigned question in the lesson that isn't answered yet.
 */
export async function getMyTodo() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: true, items: [] };

  const db = service();
  const rows = await fetchAll(() =>
    db.from("assigned_questions")
      .select("question_id, lesson_slug, assigned_at, due_date")
      .eq("student_id", user.id)
      .order("assigned_at", { ascending: true })
  );
  if (!rows.length) return { ok: true, items: [] };

  // where each assignable question sits, in workbook order
  const where = new Map();
  const lessonInfo = new Map();
  let position = 0;
  for (const l of buildLessons()) {
    lessonInfo.set(l.slug, l);
    for (const p of l.problems) for (const q of p.questions) where.set(q.id, { slug: l.slug, problem: p.problem, role: q.role, n: q.n, position: position++ });
  }

  // which of them are answered
  const ids = [...new Set(rows.map((r) => r.question_id))];
  const answered = new Set();
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const found = await fetchAll(() =>
      db.from("events")
        .select("question_id")
        .eq("student_id", user.id)
        .eq("event_type", "answered")
        .in("context", ["workbook", "classroom"])
        .in("question_id", chunk)
        .order("created_at", { ascending: true })
    );
    for (const r of found) answered.add(r.question_id);
  }

  const byLesson = new Map();
  for (const r of rows) {
    const place = where.get(r.question_id);
    if (!place) continue; // the id is no longer in any workbook, so there's nothing to open
    if (!byLesson.has(place.slug)) byLesson.set(place.slug, { slug: place.slug, first: r.assigned_at, questions: [] });
    byLesson.get(place.slug).questions.push({ id: r.question_id, due: r.due_date ?? null, ...place });
  }

  // lessons the menu doesn't list: fall back to where the student last opened them
  const { data: positions } = await db
    .from("lesson_positions").select("container_id, path").eq("student_id", user.id);
  const visited = new Map((positions ?? []).map((p) => [p.container_id, p.path]));

  const items = [...byLesson.values()]
    .map((l) => {
      const wb = workbooks[l.slug];
      const info = lessonInfo.get(l.slug);
      const questions = l.questions.sort((a, b) => a.position - b.position);
      const open = questions.find((q) => !answered.has(q.id));
      return {
        slug: l.slug,
        topic: info?.topic ?? "Workbook",
        title: info?.title ?? l.slug,
        href: lessonHref(l.slug, wb) ?? visited.get(l.slug) ?? null,
        total: questions.length,
        done: questions.filter((q) => answered.has(q.id)).length,
        next: open ? { questionId: open.id, problem: open.problem } : null,
        // the soonest due date among the questions still to do ("YYYY-MM-DD"), or null
        due: questions.filter((q) => !answered.has(q.id) && q.due).map((q) => q.due).sort()[0] ?? null,
        first: l.first,
        // every assigned question in this lesson, in workbook order
        questions: questions.map((q) => ({ id: q.id, problem: q.problem, role: q.role, n: q.n, due: q.due, done: answered.has(q.id) })),
      };
    })
    // soonest due date first; work with no due date after that, oldest assignment first
    .sort((a, b) => {
      if (a.due !== b.due) return a.due === null ? 1 : b.due === null ? -1 : a.due < b.due ? -1 : 1;
      return a.first < b.first ? -1 : a.first > b.first ? 1 : 0;
    });

  return { ok: true, items };
}