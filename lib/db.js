// lib/db.js
// The ONLY file that talks to the database. Every read and write goes through here.

import { createClient } from "@/lib/supabase/client";

export const supabase = createClient();

/**
 * Record one thing the logged-in student did.
 *   eventType: "answered" | "viewed" | "revealed"
 *   context:   "workbook" | "classroom" | "quiz"
 *   attemptId: (quiz only) one id per Start click, so retakes are separate attempts
 * Silently does nothing if no one is logged in.
 */
export async function logEvent({
  questionId,
  eventType,
  answer = null,
  correct = null,
  context,
  containerId,
  attemptId = null,
}) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const { error } = await supabase.from("events").insert({
    student_id: user.id,
    question_id: questionId,
    event_type: eventType,
    answer,
    correct,
    context,
    container_id: containerId,
    attempt_id: attemptId,
  });
  if (error) console.error("logEvent failed:", error.message);
}

/** All of the logged-in student's notes for these question ids, keyed by id. */
export async function getNotes(questionIds) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || questionIds.length === 0) return {};

  const { data, error } = await supabase
    .from("notes")
    .select("question_id, body, updated_at")
    .eq("student_id", user.id)
    .in("question_id", questionIds);

  if (error) {
    console.error("getNotes", error);
    return {};
  }

  const map = {};
  for (const row of data) map[row.question_id] = row;
  return map;
}
/** Create or overwrite the logged-in student's note on one question. */
export async function saveNote(questionId, body) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "not signed in" };

  const { error } = await supabase
    .from("notes")
    .upsert(
      {
        student_id: user.id,
        question_id: questionId,
        body,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "student_id,question_id" }
    );

  if (error) console.error("saveNote", error);
  return { error };
}

/** Latest answer per question for the logged-in student in one container. */
export async function getSavedAnswers(containerId) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return {};

  const { data, error } = await supabase
    .from("events")
    .select("question_id, answer, created_at")
    .eq("student_id", user.id)
    .eq("container_id", containerId)
    .eq("event_type", "answered")
    .order("created_at", { ascending: true });

  if (error) { console.error("getSavedAnswers failed:", error.message); return {}; }

  const map = {};
  for (const row of data) map[row.question_id] = row.answer;   // later rows win
  return map;
}

/**
 * The logged-in student's most recent attempt at one quiz:
 *   { attemptId, takenAt, answers: { [questionId]: { answer, correct } } }
 * or null if they've never taken it.
 */
export async function getLatestQuizAttempt(quizId) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("events")
    .select("question_id, answer, correct, attempt_id, created_at")
    .eq("student_id", user.id)
    .eq("container_id", quizId)
    .eq("context", "quiz")
    .eq("event_type", "answered")
    .order("created_at", { ascending: true });

  if (error) { console.error("getLatestQuizAttempt failed:", error.message); return null; }
  if (!data?.length) return null;

  // Latest attempt = the attempt_id of the newest row (rows without one count as "legacy").
  const latestId = data[data.length - 1].attempt_id ?? "legacy";
  const rows = data.filter((r) => (r.attempt_id ?? "legacy") === latestId);

  const answers = {};
  for (const r of rows) answers[r.question_id] = { answer: r.answer, correct: !!r.correct }; // later rows win
  return { attemptId: latestId, takenAt: rows[rows.length - 1].created_at, answers };
}

// ── Lesson position ("where you left off") ──────────────────────────────
// One row per student per lesson in the `lesson_positions` table.
// Students only: tutors and admins always open a lesson on problem 1.

const roleCache = {};
async function getRole(userId) {
  if (!(userId in roleCache)) {
    const { data, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();
    if (error) { console.error("getRole failed:", error.message); return null; }
    roleCache[userId] = data?.role ?? null;
  }
  return roleCache[userId];
}

/** Role of the logged-in user ("student" | "tutor" | "admin"), or null if signed out. */
export async function getMyRole() {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    return await getRole(user.id);
  } catch (e) {
    console.error("getMyRole failed:", e);
    return null;
  }
}

/** The lesson the logged-in student was in most recently, or null. For the home page card. */
export async function getLastLessonPosition() {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    if ((await getRole(user.id)) !== "student") return null;

    const { data, error } = await supabase
      .from("lesson_positions")
      .select("container_id, problem_number, path, title, subtitle, updated_at")
      .eq("student_id", user.id)
      .not("path", "is", null)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) { console.error("getLastLessonPosition failed:", error.message); return null; }
    return data;
  } catch (e) {
    console.error("getLastLessonPosition failed:", e);
    return null;
  }
}

/** The logged-in student's saved position in one lesson, or null. */
export async function getLessonPosition(containerId) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    if ((await getRole(user.id)) !== "student") return null;

    const { data, error } = await supabase
      .from("lesson_positions")
      .select("problem_number, updated_at")
      .eq("student_id", user.id)
      .eq("container_id", containerId)
      .maybeSingle();

    if (error) { console.error("getLessonPosition failed:", error.message); return null; }
    return data;
  } catch (e) {
    console.error("getLessonPosition failed:", e);
    return null;
  }
}

/** Remember which problem the logged-in student is on in one lesson. */
export async function saveLessonPosition({ containerId, problemNumber, path = null, title = null, subtitle = null }) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    if ((await getRole(user.id)) !== "student") return;

    const { error } = await supabase
      .from("lesson_positions")
      .upsert(
        {
          student_id: user.id,
          container_id: containerId,
          problem_number: problemNumber,
          path,
          title,
          subtitle,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "student_id,container_id" }
      );
    if (error) console.error("saveLessonPosition failed:", error.message);
  } catch (e) {
    console.error("saveLessonPosition failed:", e);
  }
}

/**
 * Tutors and admins: tick or untick "Reviewed" on one of a student's questions.
 * Stored in the `question_reviews` table, one row per student per question.
 */
export async function setQuestionReviewed(studentId, questionId, reviewed) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: "not signed in" };

    const { error } = reviewed
      ? await supabase
          .from("question_reviews")
          .upsert(
            {
              student_id: studentId,
              question_id: questionId,
              reviewed_by: user.id,
              reviewed_at: new Date().toISOString(),
            },
            { onConflict: "student_id,question_id" }
          )
      : await supabase
          .from("question_reviews")
          .delete()
          .eq("student_id", studentId)
          .eq("question_id", questionId);

    if (error) console.error("setQuestionReviewed failed:", error.message);
    return { error: error?.message ?? null };
  } catch (e) {
    console.error("setQuestionReviewed failed:", e);
    return { error: String(e) };
  }
}

/** Ids of the questions assigned to the logged-in student (a Set). Empty for anyone else. */
export async function getMyAssignedIds() {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return new Set();
    const { data, error } = await supabase
      .from("assigned_questions")
      .select("question_id")
      .eq("student_id", user.id);
    if (error) { console.error("getMyAssignedIds failed:", error.message); return new Set(); }
    return new Set((data ?? []).map((r) => r.question_id));
  } catch (e) {
    console.error("getMyAssignedIds failed:", e);
    return new Set();
  }
}

/** Sign the current user out. */
export async function signOut() {
  await supabase.auth.signOut();
}