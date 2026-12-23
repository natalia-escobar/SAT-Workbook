"use client";

// components/StudentSearch.jsx
// Admin only: a search bar above the student list. While there's something typed, it shows
// matching students in one flat list; otherwise it shows the normal list (children).

import { useState } from "react";
import Link from "next/link";

// lowercase, without accents, so "jose" finds "José"
const plain = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function StudentSearch({ students, children }) {
  const [text, setText] = useState("");
  const words = plain(text).split(/\s+/).filter(Boolean);
  const searching = words.length > 0;

  const matches = searching
    ? students.filter((s) => {
        const all = plain([s.name, s.tutor, s.classLabel, ...s.groups].join(" "));
        return words.every((w) => all.includes(w));
      })
    : [];

  return (
    <>
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search by student, tutor, group or class"
        aria-label="Search students"
        style={{
          width: "100%",
          padding: "12px 16px",
          border: "1px solid #b0b0ae",
          borderRadius: 10,
          background: "#fff",
          color: "#1a1a1a",
          font: "inherit",
          fontSize: 15,
        }}
      />

      {searching && (
        <div style={{ marginTop: 16 }}>
          <p role="status" style={{ fontSize: 13, color: "#666" }}>
            {matches.length === 0
              ? "No students match."
              : `${matches.length} ${matches.length === 1 ? "student" : "students"}`}
          </p>
          {matches.map((s) => (
            <Link
              key={s.id}
              href={`/tutor/${s.id}`}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
                marginTop: 8,
                padding: "14px 20px",
                border: "0.5px solid #e0e0de",
                borderRadius: 10,
                background: "#fff",
                color: "#1a1a1a",
                textDecoration: "none",
              }}
            >
              <span>
                <span style={{ display: "block", fontSize: 16, fontWeight: 600 }}>{s.name}</span>
                <span style={{ display: "block", marginTop: 2, fontSize: 13, color: "#666" }}>
                  {[s.tutor, ...s.groups, s.classLabel].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span style={{ fontSize: 13, color: "#666", whiteSpace: "nowrap" }}>{s.lastActive}</span>
            </Link>
          ))}
        </div>
      )}

      {/* hidden, not removed, so open tutor sections stay open after a search */}
      <div hidden={searching}>{children}</div>
    </>
  );
}