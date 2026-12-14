// data/lessonMenu.js
// The one list of lessons. Both the home page list (components/HomeMenu.jsx) and the
// student sidebar (components/AppShell.jsx) are built from this file, so a lesson
// added here shows up in both places.
//
// Each group is a heading with the lessons under it:
//   { title: "Heading", items: [{ title: "Lesson name", href: "/page/address" }] }
// Add  kind: "quiz"  to an item that is a checkpoint quiz.

export const PARABOLA_MENU = [
  {
    title: "Equivalent Forms",
    items: [
      { title: "Equivalent Forms", href: "/workbook/parabola/equivalent-to/simple-equivalent-to" },
      { title: "Equivalent Forms Quiz", href: "/workbook/parabola/equivalent-to/quiz", kind: "quiz" },
    ],
  },
  {
    title: "Evaluating a Function",
    items: [
      { title: "Evaluating a Function", href: "/workbook/parabola/equivalent-to/evaluating-a-function" },
    ],
  },
  {
    title: "Graphs & Points",
    items: [
      { title: "Graphing Functions", href: "/workbook/parabola/quadratic-functions-graphs-and-points/graphing-functions" },
      { title: "Graphing Translations", href: "/workbook/parabola/quadratic-functions-graphs-and-points/graphing-translations" },
      { title: "Finding the Equation, Points on the Graph, or Graph", href: "/workbook/parabola/quadratic-functions-graphs-and-points/graphing-3c" },
      { title: "Best Interpretation of a Point", href: "/workbook/parabola/quadratic-functions-graphs-and-points/interpretation-of-point" },
      { title: "Writing Quadratic Equations from a Word Problem", href: "/workbook/parabola/quadratic-functions-graphs-and-points/quadratic-from-wp" },
    ],
  },
  {
    title: "Y-Intercept",
    items: [
      { title: "Y-Intercept", href: "/workbook/parabola/quadratic-functions-graphs-and-points/y-intercept" },
      { title: "Y-Intercept Quiz", href: "/workbook/parabola/quadratic-functions-graphs-and-points/y-intercept/quiz", kind: "quiz" },
    ],
  },
  {
    title: "Vertex",
    items: [
      { title: "Vertex", href: "/workbook/parabola/quadratic-functions-graphs-and-points/vertex" },
    ],
  },
  {
    title: "X-Intercept",
    items: [
      { title: "X-Intercept", href: "/workbook/parabola/quadratic-functions-graphs-and-points/x-intercept" },
      { title: "Discriminant Theory", href: "/workbook/parabola/quadratic-functions-graphs-and-points/discriminant-theory" },
    ],
  },
  { title: "Mixed Practice", items: [] },
  {
    title: "Miscellaneous",
    items: [
      { title: "Miscellaneous", href: "/workbook/parabola/misc/miscellaneous" },
    ],
  },
];

// Only shown to admins, DDCUS tutors, and their students.
export const DDCUS_MENU = [
  {
    title: "Amuni's Class",
    items: [
      { title: "Lesson 3", href: "/classroom/amuni/lesson-3" },
      { title: "Lesson 4", href: "/classroom/amuni/lesson-4" },
      { title: "Lesson 5", href: "/classroom/amuni/lesson-5" },
      { title: "Lesson 6", href: "/classroom/amuni/lesson-6" },
    ],
  },
  {
    title: "Natalia's Class",
    items: [
      { title: "Triangles", href: "/classroom/natalia/triangles" },
    ],
  },
];