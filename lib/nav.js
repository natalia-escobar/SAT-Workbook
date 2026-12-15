// lib/nav.js
// The one menu tree. The sidebar (components/AppShell.jsx) and the breadcrumb at the top
// of each page (components/Breadcrumb.jsx) are both built from it, so they always match.
//
// A group (has `children`) only opens and closes; a link (has `href`) goes to a page.
// Everyone gets the same Lessons section, built from data/lessonMenu.js. People with
// DDCUS access also get a DDCUS section. Admins additionally get Curriculum and Management.
// To add a lesson, edit data/lessonMenu.js. To add a topic next to Parabola, or ACT next
// to SAT, add an entry in lessonsSection() below.

import { PARABOLA_MENU, DDCUS_MENU } from "@/data/lessonMenu";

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

// `crumb` only affects the breadcrumb:  "skip" leaves that level out of the path,
// "join" glues its name onto the next level (SAT + Math = "SAT Math").
// withEmpty adds subjects that have no lessons yet (Verbal). Only the breadcrumb asks for
// them, so they show in its dropdown but not in the sidebar.
const lessonsSection = (withEmpty) => ({
  id: "lessons", label: "Lessons", icon: "ti-book", crumb: "skip",
  children: [
    {
      id: "sat", label: "SAT", crumb: "join",
      children: [
        {
          // flyout: on a wide screen Math opens side panels (topics, then subtopics, then
          // lessons) that float over the page instead of dropping open inside the sidebar
          id: "sat-math", label: "Math", flyout: true,
          children: [
            { id: "parabola", label: "Parabola", children: menuToNodes(PARABOLA_MENU, "par", false) },
          ],
        },
        ...(withEmpty ? [{ id: "sat-verbal", label: "Verbal", children: [] }] : []),
      ],
    },
  ],
});

const ddcusSection = () => ({
  id: "ddcus", label: "DDCUS", icon: "ti-school",
  children: menuToNodes(DDCUS_MENU, "ddcus", false),
});

export function buildNav(role, showDdcus, withEmpty = false) {
  const lessons = [lessonsSection(withEmpty), ...(showDdcus ? [ddcusSection()] : [])];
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

// only one of these top-level sections is open at a time in the sidebar
export const TOP_IDS = ["curriculum", "lessons", "ddcus", "management"];

// ids of the groups that contain the link for the current page
export function groupsForPath(nodes, pathname, trail = []) {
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
export function findNode(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.children) {
      const found = findNode(n.children, id);
      if (found) return found;
    }
  }
  return null;
}

// ── Breadcrumb ─────────────────────────────────────────────────────────
// a name for any menu entry: groups have an id, links have an href
export const navKey = (n) => n.id ?? n.href;

// every entry from the top of the tree down to the page's own link
function trailForPath(nodes, pathname, trail = []) {
  for (const n of nodes) {
    if (n.children) {
      const found = trailForPath(n.children, pathname, [...trail, n]);
      if (found) return found;
    } else if (n.match(pathname)) {
      return [...trail, n];
    }
  }
  return null;
}

// The breadcrumb for a page, or null if the page isn't in the menu.
//   crumbs: one per level shown, e.g. SAT Math > Parabola > Graphs & Points > Graphing Functions.
//           `siblings` is everything at that level (what the crumb's dropdown lists) and
//           `prefix` is text put in front of each sibling's name ("SAT " for Math).
//   onPath: keys of every entry on the way to this page, for marking the current one.
export function crumbsForPath(pathname) {
  // the full tree: a breadcrumb only ever lists the levels of the page someone is already on
  const trail = trailForPath(buildNav("admin", true, true), pathname);
  if (!trail) return null;
  const crumbs = [];
  let prefix = "";
  trail.forEach((node, i) => {
    if (node.crumb === "skip") return;
    if (node.crumb === "join") { prefix = `${node.label} `; return; }
    const parent = trail[i - 1];
    crumbs.push({
      key: navKey(node),
      label: prefix + node.label,
      node,
      siblings: parent ? parent.children : [node],
      prefix,
    });
    prefix = "";
  });
  // a lesson with the same name as its folder shows once, not twice (Vertex > Vertex)
  const n = crumbs.length;
  if (n >= 2 && crumbs[n - 1].node.label === crumbs[n - 2].node.label) crumbs.pop();
  return { crumbs, onPath: new Set(trail.map(navKey)) };
}