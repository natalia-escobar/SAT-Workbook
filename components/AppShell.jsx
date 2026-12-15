"use client";

// components/AppShell.jsx
// Wraps every page. When logged in, shows a left sidebar (brand, nav, account, sign out)
// and the page content beside it. The sidebar can collapse to an icon rail; the choice is
// remembered per browser. On /login and /signup (or logged out) it's just the content.

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase, signOut } from "@/lib/db";
import useShowAnswers, { setShowAnswers } from "@/lib/useShowAnswers";
import ClassBar from "@/components/ClassSession";
import { PARABOLA_MENU, DDCUS_MENU } from "@/data/lessonMenu";

const STORAGE_KEY = "sidebar-collapsed";

// ── Sidebar menu ───────────────────────────────────────────────────────
// A group (has `children`) only opens and closes; a link (has `href`) goes to a page.
// Everyone gets the same Lessons section, built from data/lessonMenu.js, where Parabola
// opens into its full list of lessons. People with DDCUS access also get a DDCUS section.
// Admins additionally get Curriculum and Management.
// To add a lesson, edit data/lessonMenu.js. To add a topic next to Parabola, or ACT next
// to SAT, add an entry in lessonsSection() below.
const lessonLink = (it) => ({ label: it.title, href: it.href, match: (p) => p === it.href });

// Every heading is a folder holding its lessons; empty headings are left out.
// (Pass flattenSingles = true to turn a one-lesson heading into a plain link instead.)
function menuToNodes(groups, prefix, flattenSingles) {
  return groups
    .filter((g) => g.items.length > 0)
    .map((g, i) =>
      flattenSingles && g.items.length === 1
        ? lessonLink(g.items[0])
        : { id: `${prefix}-${i}`, label: g.title, children: g.items.map(lessonLink) }
    );
}

const lessonsSection = () => ({
  id: "lessons", label: "Lessons", icon: "ti-book",
  children: [
    {
      id: "sat", label: "SAT",
      children: [
        {
          // flyout: on a wide screen Math opens side panels (topics, then subtopics, then
          // lessons) that float over the page instead of dropping open inside the sidebar
          id: "sat-math", label: "Math", flyout: true,
          children: [
            { id: "parabola", label: "Parabola", children: menuToNodes(PARABOLA_MENU, "par", false) },
          ],
        },
      ],
    },
  ],
});

const ddcusSection = () => ({
  id: "ddcus", label: "DDCUS", icon: "ti-school",
  children: menuToNodes(DDCUS_MENU, "ddcus", false),
});

function buildNav(role, showDdcus) {
  const lessons = [lessonsSection(), ...(showDdcus ? [ddcusSection()] : [])];
  if (role !== "admin") return lessons;
  return [
    {
      id: "curriculum", label: "Curriculum", icon: "ti-books",
      children: [
        { label: "Figure builder", href: "/admin/figures", match: (p) => p.startsWith("/admin/figures") },
      ],
    },
    ...lessons,
    {
      id: "management", label: "Management", icon: "ti-users",
      children: [
        { label: "Students", href: "/tutor", match: (p) => p.startsWith("/tutor") },
        { label: "Tutors", href: "/admin/classes", match: (p) => p.startsWith("/admin/classes") },
      ],
    },
  ];
}
// only one of these top-level sections is open at a time
const TOP_IDS = ["curriculum", "lessons", "ddcus", "management"];

// ids of the groups that contain the link for the current page
function groupsForPath(nodes, pathname, trail = []) {
  for (const n of nodes) {
    if (n.children) {
      const found = groupsForPath(n.children, pathname, [...trail, n.id]);
      if (found) return found;
    } else if (n.match(pathname)) {
      return trail;
    }
  }
  return null;
}

// the menu entry with this id, wherever it sits in the tree
function findNode(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.children) {
      const found = findNode(n.children, id);
      if (found) return found;
    }
  }
  return null;
}

export default function AppShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const showAnswers = useShowAnswers();
  // which sidebar groups are open. Everything starts closed on the home page;
  // on any other page the groups holding that page start open.
  const [openIds, setOpenIds] = useState(() =>
    pathname === "/" ? [] : groupsForPath(buildNav("admin", false), pathname) ?? []
  );

  // the floating side panels: [] when closed, otherwise the ids picked so far,
  // e.g. ["sat-math", "parabola", "par-0"] = Math > Parabola > first subtopic
  const [flyout, setFlyout] = useState([]);

  const toggleGroup = (id) => {
    setFlyout([]);
    setOpenIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      // only one top-level section open at a time
      const kept = TOP_IDS.includes(id) ? prev.filter((x) => !TOP_IDS.includes(x)) : prev;
      return [...kept, id];
    });
  };

  // who's logged in
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { if (!cancelled) setMe(null); return; }
      const { data } = await supabase
        .from("profiles")
        .select("full_name, role")
        .eq("id", user.id)
        .single();
      if (!cancelled) setMe(data ?? { full_name: user.email, role: "student" });
    })();
    return () => { cancelled = true; };
  }, [pathname]);

  // ── sidebar menu for whoever is signed in ──
  const role = me?.role ?? null;
  const [showDdcus, setShowDdcus] = useState(false);
  useEffect(() => {
    if (!role) return;
    let cancelled = false;
    fetch("/api/ddcus-access")
      .then((r) => (r.ok ? r.json() : { access: false }))
      .then((d) => { if (!cancelled) setShowDdcus(!!d.access); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [role]);
  const nav = useMemo(() => buildNav(role, showDdcus), [role, showDdcus]);
  // once the menu is known, open the groups that hold the page they're on.
  // On a narrow window the menu sits above the page, so it starts closed there
  // and closes again after a link is chosen, to keep the lesson in view.
  const isNarrow = () => typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches;
  useEffect(() => {
    if (!role) return;
    setOpenIds(pathname === "/" || isNarrow() ? [] : groupsForPath(nav, pathname) ?? []);
  }, [nav]);
  useEffect(() => {
    if (isNarrow()) setOpenIds([]);
    setFlyout([]);
  }, [pathname]);
  // Math (wide screens): open or close the floating panels. If the page they're on is
  // inside Math, the panels open straight to it. On a narrow window it behaves like
  // any other group and drops open in place.
  const toggleFlyout = (node) => {
    if (isNarrow()) { toggleGroup(node.id); return; }
    setFlyout((prev) => {
      if (prev[0] === node.id) return [];
      const trail = groupsForPath(nav, pathname) ?? [];
      const at = trail.indexOf(node.id);
      return at >= 0 ? trail.slice(at) : [node.id];
    });
  };
  // the panels close when you click anywhere outside the menu, or press Escape
  useEffect(() => {
    if (!flyout.length) return;
    const onDown = (e) => {
      if (!e.target.closest?.(".app-sidebar, .app-flyouts")) setFlyout([]);
    };
    const onKey = (e) => { if (e.key === "Escape") setFlyout([]); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [flyout.length]);
  // narrow window: the sections are dropdowns, so clicking anywhere else closes them
  const navRef = useRef(null);
  useEffect(() => {
    const onDown = (e) => {
      if (!isNarrow()) return;
      if (navRef.current && !navRef.current.contains(e.target)) setOpenIds((prev) => (prev.length ? [] : prev));
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, []);

  // remembered collapse state
  useEffect(() => {
    try { setCollapsed(localStorage.getItem(STORAGE_KEY) === "1"); } catch {}
  }, []);

  const toggle = () => {
    setFlyout([]);
    setCollapsed((c) => {
      try { localStorage.setItem(STORAGE_KEY, c ? "0" : "1"); } catch {}
      return !c;
    });
  };

  const bare = pathname === "/login" || pathname === "/signup" || !me;
  if (bare) return <>{children}</>;

  const isTutor = me.role === "tutor" || me.role === "admin";
  const inTutorView = pathname.startsWith("/tutor");
  const inProgress = pathname.startsWith("/progress");
  const isAdmin = me.role === "admin";
  const isStudent = !isTutor;

  const renderAdminNav = (nodes, depth = 0) =>
    nodes.map((n) => {
      if (!n.children) {
        return (
          <Link
            key={n.href}
            href={n.href}
            className={`app-nav-link app-nav-sub ${n.match(pathname) ? "active" : ""}`}
            title={n.label}
          >
            <span>{n.label}</span>
          </Link>
        );
      }
      const open = openIds.includes(n.id);
      const picked = !!n.flyout && flyout[0] === n.id;
      return (
        <div key={n.id} className="app-nav-section">
          <button
            type="button"
            className={`app-nav-link app-nav-group ${depth > 0 ? "app-nav-sub" : ""} ${open ? "open" : ""} ${n.flyout ? "is-flyout" : ""} ${picked ? "picked" : ""}`}
            onClick={() => (n.flyout ? toggleFlyout(n) : toggleGroup(n.id))}
            aria-expanded={open || picked}
            title={n.label}
          >
            {n.icon && <i className={`ti ${n.icon}`} />}
            <span>{n.label}</span>
            <i className="ti ti-chevron-right app-nav-chevron" />
          </button>
          {open && (
            <div className={`app-nav-children ${depth > 0 ? "nested" : ""} ${n.flyout ? "flyout-inline" : ""}`}>
              {renderAdminNav(n.children, depth + 1)}
            </div>
          )}
        </div>
      );
    });

  // one list per open panel: Math's topics, then the picked topic's subtopics, then its lessons
  const flyoutPanels = [];
  if (flyout.length && !collapsed) {
    let node = findNode(nav, flyout[0]);
    for (let i = 0; node?.children; i++) {
      flyoutPanels.push(node.children);
      node = node.children.find((c) => c.id && c.id === flyout[i + 1]);
    }
  }
  const pickInPanel = (depth, id) =>
    setFlyout((prev) =>
      prev[depth + 1] === id ? prev.slice(0, depth + 1) : [...prev.slice(0, depth + 1), id]
    );

  const handleSignOut = async () => {
    await signOut();
    router.replace("/login");
    router.refresh();
  };

  return (
    <div className={`app-shell ${collapsed ? "collapsed" : ""}`}>
      <aside className="app-sidebar has-tree">
        <div className="app-sidebar-top">
          <Link href="/" className="app-brand" title="Beck Workbook">
            <span className="app-brand-full">Beck College Prep</span>
            <span className="app-brand-short">B</span>
          </Link>
          <button
            type="button"
            className="app-toggle"
            onClick={toggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand" : "Collapse"}
          >
            <i className={`ti ${collapsed ? "ti-layout-sidebar-left-expand" : "ti-layout-sidebar-left-collapse"}`} />
          </button>
        </div>

        <nav className="app-nav app-nav-tree" ref={navRef}>
          {renderAdminNav(nav)}
          {isStudent && (
            <Link href="/progress" className={`app-nav-link ${inProgress ? "active" : ""}`} title="My progress">
              <i className="ti ti-chart-bar" />
              <span>My progress</span>
            </Link>
          )}
          {isTutor && !isAdmin && (
            <Link href="/tutor" className={`app-nav-link ${inTutorView ? "active" : ""}`} title="My students">
              <i className="ti ti-users" />
              <span>My students</span>
            </Link>
          )}
        </nav>

        {isTutor && (
          <button
            type="button"
            className={`app-switch ${showAnswers ? "on" : ""}`}
            onClick={() => setShowAnswers(!showAnswers)}
            role="switch"
            aria-checked={showAnswers}
            title={showAnswers ? "Answers shown — click to hide" : "Show answers in workbooks"}
          >
            <i className={`ti ${showAnswers ? "ti-eye" : "ti-eye-off"}`} />
            <span className="app-switch-label">Show answers</span>
            <span className="app-switch-track"><span className="app-switch-knob" /></span>
          </button>
        )}

        <div className="app-account">
          <div className="app-account-text">
            <div className="app-account-name">{me.full_name}</div>
            {isTutor && <div className="app-account-role">{me.role}</div>}
          </div>
          <button type="button" onClick={handleSignOut} className="app-signout" title="Sign out">
            <i className="ti ti-logout" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Math's floating panels: they sit on top of the page and close once a lesson is picked */}
      {flyoutPanels.length > 0 && (
        <div className="app-flyouts">
          {flyoutPanels.map((items, depth) => (
            <div key={flyout[depth]} className="app-flyout-panel">
              {items.map((n) =>
                n.children ? (
                  <button
                    key={n.id}
                    type="button"
                    className={`app-nav-link app-nav-group ${flyout[depth + 1] === n.id ? "picked" : ""}`}
                    onClick={() => pickInPanel(depth, n.id)}
                    aria-expanded={flyout[depth + 1] === n.id}
                  >
                    <span>{n.label}</span>
                    <i className="ti ti-chevron-right app-nav-chevron" />
                  </button>
                ) : (
                  <Link
                    key={n.href}
                    href={n.href}
                    className={`app-nav-link ${n.match(pathname) ? "active" : ""}`}
                    onClick={() => setFlyout([])}
                  >
                    <span>{n.label}</span>
                  </Link>
                )
              )}
            </div>
          ))}
        </div>
      )}

      <div className="app-main">{children}</div>

      {/* tutors/admins: Start class picker + the floating End class bar, on every page */}
      {isTutor && <ClassBar />}
    </div>
  );
}