"use client";

// components/Breadcrumb.jsx
// The path at the top of a page: SAT Math > Parabola > Evaluating a Function.
// It is built from the same menu tree as the sidebar (lib/nav.js), so the two always match.
// Every level is a button that opens a dropdown listing everything at that level.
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
  const [openKey, setOpenKey] = useState(null); // which dropdown is open: a crumb's key, "more" or "back"
  const [tight, setTight] = useState(false);    // true when the full path doesn't fit on one line
  const wrapRef = useRef(null);
  const rulerRef = useRef(null);

  // Does the whole path fit? An invisible copy of it (the "ruler") is measured against
  // the space available, again whenever the window changes size.
  useEffect(() => {
    const wrap = wrapRef.current;
    const ruler = rulerRef.current;
    if (!wrap || !ruler) return;
    const check = () => setTight(ruler.offsetWidth > wrap.clientWidth);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(wrap);
    document.fonts?.ready?.then(check);
    return () => ro.disconnect();
  }, [pathname]);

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
  const first = crumbs[0];
  const last = crumbs[crumbs.length - 1];
  const parent = crumbs.length > 1 ? crumbs[crumbs.length - 2] : null;
  // too long for one line: the middle levels fold into "…"
  const middle = tight && crumbs.length > 2 ? crumbs.slice(1, -1) : [];
  const shown = middle.length ? [first, "more", last] : crumbs;

  const flip = (k) => setOpenKey((cur) => (cur === k ? null : k));
  const menu = (nodes, prefix, startOpen) => (
    <div className="crumb-menu">
      <CrumbList
        nodes={nodes}
        prefix={prefix}
        onPath={onPath}
        pathname={pathname}
        startOpen={startOpen}
        onPick={() => setOpenKey(null)}
      />
    </div>
  );

  return (
    <nav className="crumbs" aria-label="Breadcrumb" ref={wrapRef}>
      {/* invisible full-length copy, only used to measure whether the path fits */}
      <div className="crumbs-row crumbs-ruler" ref={rulerRef} aria-hidden="true">
        {crumbs.map((c, i) => (
          <span key={c.key} className="crumb-wrap">
            <span className="crumb">{c.label}</span>
            {i < crumbs.length - 1 && <span className="crumb-sep">›</span>}
          </span>
        ))}
      </div>

      {/* wide screens: the path, each level a dropdown */}
      <div className="crumbs-row">
                {shown.map((c, i) => {
          // the lesson you're on is just a title, not a dropdown
          if (c === last) {
            return (
              <span key={c.key} className="crumb-wrap">
                <h1 className="crumb current" style={{ cursor: "auto" }} aria-current="page">{c.label}</h1>
              </span>
            );
          }
          const isMore = c === "more";
          const k = isMore ? "more" : c.key;
          const open = openKey === k;
          return (
            <span key={k} className="crumb-wrap">
              <button
                type="button"
                className={`crumb ${open ? "open" : ""}`}
                onClick={() => flip(k)}
                aria-expanded={open}
                aria-label={isMore ? "Show the levels in between" : undefined}
              >
                {isMore ? "…" : c.label}
              </button>
              {open &&
                (isMore
                  ? menu(middle[0].siblings, middle[0].prefix, new Set(middle.map((m) => m.key)))
                  : menu(c.siblings, c.prefix))}
              {/* the arrow sits after a level, so a long lesson name that wraps starts its line cleanly */}
              <span className="crumb-sep" aria-hidden="true">›</span>
            </span>
          );
        })}  
      </div>

      {/* phones: the level above with a back arrow, and the lesson as the title beneath */}
      <div className="crumbs-phone">
        {parent && (
          <span className="crumb-wrap">
            <button
              type="button"
              className="crumbs-back"
              onClick={() => flip("back")}
              aria-expanded={openKey === "back"}
            >
              <i className="ti ti-arrow-left" />
              {parent.label}
            </button>
            {openKey === "back" && menu(last.siblings, last.prefix)}
          </span>
        )}
        <h1 className="crumbs-title">{last.label}</h1>
      </div>
    </nav>
  );
}