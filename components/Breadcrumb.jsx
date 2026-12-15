"use client";

// components/Breadcrumb.jsx
// The heading at the top of a page: the lesson name as the big title, with the path to it
// in small gray text above (SAT Math > Parabola). It is built from the same menu tree as
// the sidebar (lib/nav.js), so the two always match.
// Every level in the path opens a dropdown listing everything at that level, and the
// arrow beside the title lists the other lessons to switch to.
//
// Use it at the top of any page that is in the menu:   <Breadcrumb fallbackTitle={topic.name} />
// fallbackTitle is the plain title shown if the page hasn't been added to the menu yet.

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { crumbsForPath, navKey } from "@/lib/nav";

// The list inside a dropdown. A lesson is a link. A folder (a group with lessons inside,
// which has no page of its own) opens in place to show what it holds.
function CrumbList({ nodes, prefix = "", onPath, pathname, startOpen, onPick }) {
  const [openKeys, setOpenKeys] = useState(() =>
    nodes.filter((n) => n.children && startOpen?.has(navKey(n))).map(navKey)
  );
  const toggle = (k) =>
    setOpenKeys((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));

  return nodes.map((n) => {
    const k = navKey(n);
    if (!n.children) {
      const current = n.match(pathname);
      return (
        <Link key={k} href={n.href} className={`crumb-item ${current ? "current" : ""}`} onClick={onPick}>
          <span>{prefix + n.label}</span>
          {current && <i className="ti ti-check" />}
        </Link>
      );
    }
    // a subject with no lessons yet (Verbal): listed, but nothing to open
    if (n.children.length === 0) {
      return (
        <div key={k} className="crumb-item empty" aria-disabled="true">
          <span>{prefix + n.label}</span>
          <span className="crumb-soon">Soon</span>
        </div>
      );
    }
    const open = openKeys.includes(k);
    return (
      <div key={k}>
        <button
          type="button"
          className={`crumb-item ${onPath.has(k) ? "current" : ""} ${open ? "open" : ""}`}
          onClick={() => toggle(k)}
          aria-expanded={open}
        >
          <span>{prefix + n.label}</span>
          <i className="ti ti-chevron-right" />
        </button>
        {open && (
          <div className="crumb-sub">
            <CrumbList nodes={n.children} onPath={onPath} pathname={pathname} startOpen={startOpen} onPick={onPick} />
          </div>
        )}
      </div>
    );
  });
}

export default function Breadcrumb({ fallbackTitle }) {
  const pathname = usePathname();
  const found = useMemo(() => crumbsForPath(pathname), [pathname]);
  const [openKey, setOpenKey] = useState(null); // which dropdown is open (a level's key)
  const wrapRef = useRef(null);

  // a dropdown closes when you click anywhere else, press Escape, or change page
  useEffect(() => { setOpenKey(null); }, [pathname]);
  useEffect(() => {
    if (!openKey) return;
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpenKey(null); };
    const onKey = (e) => { if (e.key === "Escape") setOpenKey(null); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openKey]);

  // a page that isn't in the menu just gets its plain title
  if (!found) {
    return fallbackTitle ? (
      <div className="crumbs"><h1 className="crumbs-title">{fallbackTitle}</h1></div>
    ) : null;
  }

  const { crumbs, onPath } = found;
  const title = crumbs[crumbs.length - 1]; // the page itself: the big title
  const parents = crumbs.slice(0, -1);     // the levels above it: the small path

  const flip = (k) => setOpenKey((cur) => (cur === k ? null : k));
  const menu = (c) => (
    <div className="crumb-menu">
      <CrumbList
        nodes={c.siblings}
        prefix={c.prefix}
        onPath={onPath}
        pathname={pathname}
        onPick={() => setOpenKey(null)}
      />
    </div>
  );

  return (
    <nav className="crumbs" aria-label="Breadcrumb" ref={wrapRef}>
      {parents.length > 0 && (
        <div className="crumbs-path">
          {parents.map((c, i) => (
            <span key={c.key} className="crumb-wrap">
              <button
                type="button"
                className={`crumb ${openKey === c.key ? "open" : ""}`}
                onClick={() => flip(c.key)}
                aria-expanded={openKey === c.key}
              >
                {c.label}
              </button>
              {openKey === c.key && menu(c)}
              {i < parents.length - 1 && <span className="crumb-sep" aria-hidden="true">›</span>}
            </span>
          ))}
        </div>
      )}

      <div className="crumb-wrap">
        <h1 className="crumbs-title">
          <button
            type="button"
            className={`crumbs-title-btn ${openKey === title.key ? "open" : ""}`}
            onClick={() => flip(title.key)}
            aria-expanded={openKey === title.key}
            title="Switch lesson"
          >
            {title.label}
            <i className="ti ti-chevron-down" />
          </button>
        </h1>
        {openKey === title.key && menu(title)}
      </div>
    </nav>
  );
}