// app/tutor/[studentId]/page.js — one student, as their tutor or an admin sees them:
// overall progress per lesson, their assigned work, then their lessons and quizzes as a
// timeline split into in-class and independent work (components/StudentTimeline.jsx).
// Click any question row to see the question, the student's answer, and the correct answer.
import Link from "next/link";
import { notFound } from "next/navigation";
import StudentReport from "@/components/StudentReport";
import { AssignWorkButton } from "@/components/AssignWork";
import { requireTutor, getStudentReport } from "@/lib/tutor";

export const dynamic = "force-dynamic";

export default async function StudentPage({ params }) {
  const { studentId } = await params;
  const [, report] = await Promise.all([requireTutor(), getStudentReport(studentId)]);
  if (!report) notFound();

  const { student, overall, openWork, days } = report;

  return (
    <main className="page">
      <Link href="/tutor" style={{ fontSize: 13, color: "#777", textDecoration: "none" }}>
        &larr; All students
      </Link>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, margin: "8px 0 4px" }}>
        <h1 style={{ fontSize: "1.6rem", fontWeight: 600 }}>{student.full_name}</h1>
        <AssignWorkButton students={[{ id: student.id, name: student.full_name }]} />
      </div>
      {student.class_label && <p style={{ color: "#777", fontSize: 14 }}>{student.class_label}</p>}

      {/* ── Overall progress, then lessons and quizzes newest first ── */}
      <StudentReport studentId={student.id} overall={overall} openWork={openWork} days={days} />
    </main>
  );
}