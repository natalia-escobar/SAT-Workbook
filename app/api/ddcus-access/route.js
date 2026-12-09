// app/api/ddcus-access/route.js
// Tells the sidebar whether the signed-in user may see the DDCUS lessons.
// Uses the same check as the home page (lib/access.js).

import { hasDdcusAccess } from "@/lib/access";

export async function GET() {
  let access = false;
  try {
    access = !!(await hasDdcusAccess());
  } catch {
    access = false;
  }
  return Response.json({ access });
}