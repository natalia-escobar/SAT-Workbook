// data/workbooks/index.js
// Registry of every workbook (subtopic) file, keyed by its slug — the same slug each
// file carries and that WorkbookView logs as the event container. Add a line per workbook.
//
// A lesson missing from this list still works for students, but the tutor and progress
// pages can't show its name or "X of Y done" total.

import equivalentTo from "@/data/equivalent-to";
import evaluatingAFunction from "@/data/evaluating-a-function";
import simpleGraphing from "@/data/simple-graphing";
import yIntercept from "@/data/y-intercept";
import vertex from "@/data/vertex";
import xIntercept from "@/data/x-intercept";
import discriminantTheory from "@/data/discriminant-theory";
import graphingFunctions from "@/data/graphing-functions";
import graphingTranslations from "@/data/graphing-translations";
import graphing3c from "@/data/graphing-3c";
import interpretationOfPoint from "@/data/interpretation-of-point";
import quadraticFromWp from "@/data/quadratic-from-wp";
import parMiscellaneous from "@/data/par-miscellaneous";

const workbooks = {
  "simple-equivalent-to": equivalentTo,
  "evaluating-a-function": evaluatingAFunction,
  "simple-graphing": simpleGraphing,
  "y-intercept": yIntercept,
  "vertex": vertex,
  "x-intercept": xIntercept,
  "discriminant-theory": discriminantTheory,
};

// These are registered under the slug written inside each file, so the key always matches
// what the lesson saves answers under. The name on the left is only used if a file has no slug.
const more = [
  ["graphing-functions", graphingFunctions],
  ["graphing-translations", graphingTranslations],
  ["graphing-3c", graphing3c],
  ["interpretation-of-point", interpretationOfPoint],
  ["quadratic-from-wp", quadraticFromWp],
  ["miscellaneous", parMiscellaneous],
];
for (const [fallbackSlug, workbook] of more) {
  workbooks[workbook.slug || fallbackSlug] = workbook;
}

export default workbooks;