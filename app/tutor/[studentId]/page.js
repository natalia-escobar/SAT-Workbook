// app/tutor/[studentId]/page.js — one student, as their tutor or an admin sees them:
// overall progress per lesson, their assigned work, then their lessons and quizzes as a
// timeline split into in-class and independent work (components/StudentTimeline.jsx).
// Click any question row to see the question, the student's answer, and the correct answer.
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStudentReport } from "@/lib/tutor";
import StudentTimeline from "@/components/StudentTimeline";
import { AssignWorkButton } from "@/components/AssignWork";

export const dynamic = "force-dynamic";

export default async function StudentPage({ params }) {
  const { studentId } = await params;
  const report = await getStudentReport(studentId);
  if (!report) notFound();

  const { student, timeline, overall, assigned } = report;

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
      <StudentTimeline timeline={timeline} overall={overall} assigned={assigned} viewer="tutor" studentId={student.id} />
    </main>
  );
}