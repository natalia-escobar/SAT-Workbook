// scripts/sync-ids.mjs
//
// Reconnects saved student work to questions whose ids were renamed.
//
// What it does:
//   1. Reads the current question bank (data/questions/).
//   2. Asks Supabase which question ids have saved work (events + notes).
//   3. For every saved id that no longer exists in the bank, looks back through
//      this project's git history to find what that question said, and matches
//      it to the question with the same text in the bank today.
//   4. Shows the list of old id -> new id, and only after you type "yes"
//      updates the events and notes tables.
//
// Run from the project folder:
//   node scripts/sync-ids.mjs            (shows the list, asks before changing)
//   node scripts/sync-ids.mjs --check    (shows the list only, never changes anything)

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const BANK_NAMES = new Set(["questionBank", "questions"]);
const SKIP_DIRS = new Set(["node_modules", ".git", ".next", ".vercel", "public"]);
const TABLES = ["events", "notes"];
const ID_COLUMN = "question_id";
const CHECK_ONLY = process.argv.includes("--check");

// ---------- small helpers ----------

function fail(message) {
  console.error("\n" + message + "\n");
  process.exit(1);
}

function git(args) {
  return execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 512,
    stdio: ["ignore", "pipe", "ignore"],
  });
}

// Same question text with different spacing/indentation still counts as the same.
function fingerprint(text) {
  return String(text).replace(/\s+/g, " ").trim();
}

function preview(text) {
  const plain = String(text)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > 70 ? plain.slice(0, 70) + "..." : plain;
}

// Pulls every { id, text } question out of whatever a data file exports.
function collectQuestions(value, found = [], seen = new Set()) {
  if (!value || typeof value !== "object" || seen.has(value)) return found;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) collectQuestions(item, found, seen);
    return found;
  }
  if (typeof value.id === "string" && typeof value.text === "string") {
    found.push({ id: value.id, text: value.text });
    return found;
  }
  for (const key of Object.keys(value)) collectQuestions(value[key], found, seen);
  return found;
}

let tempCounter = 0;
async function loadQuestionsFromSource(source) {
  // Older files import helpers from the app ("@/lib/..."). Swap those imports
  // for harmless stand-ins so the file can still be read on its own.
  const standalone = source.replace(
    /^\s*import\s+([^;]*?)\s+from\s+["'][^"']+["'];?\s*$/gm,
    (_, names) => {
      const list = names
        .replace(/[{}]/g, " ")
        .split(",")
        .map((n) => n.trim().split(/\s+as\s+/).pop())
        .filter(Boolean);
      return list.map((n) => `const ${n} = (...args) => ({ __args: args });`).join(" ");
    }
  );
  const file = path.join(os.tmpdir(), `sync-ids-${process.pid}-${tempCounter++}.mjs`);
  fs.writeFileSync(file, standalone);
  try {
    const mod = await import(pathToFileURL(file).href);
    return collectQuestions(Object.values(mod));
  } catch {
    return null;
  } finally {
    fs.rmSync(file, { force: true });
  }
}

function listFiles(dir, pattern = /\.(js|mjs|jsx)$/) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) out.push(...listFiles(full, pattern));
    }
    else if (pattern.test(entry.name)) out.push(full);
  }
  return out;
}

// Finds the question bank folder (data/questionBank, or data/questions),
// wherever the data folder sits in the project.
function findBankDirs(dir = ROOT, depth = 0, found = []) {
  if (depth > 5) return found;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (BANK_NAMES.has(entry.name) && path.basename(dir) === "data" && listFiles(full).length > 0) found.push(full);
    else findBankDirs(full, depth + 1, found);
  }
  return found;
}

function newestChange(dir) {
  return Math.max(...listFiles(dir).map((f) => fs.statSync(f).mtimeMs));
}

function chooseBankDir() {
  const flag = process.argv.find((a) => a.startsWith("--bank="));
  if (flag) {
    const chosen = path.resolve(ROOT, flag.slice("--bank=".length));
    if (!fs.existsSync(chosen)) fail(`I can't find the folder ${flag.slice("--bank=".length)}.`);
    return chosen;
  }
  const found = findBankDirs().sort((a, b) => newestChange(b) - newestChange(a));
  if (found.length === 0) {
    fail('I can\'t find a "data/questionBank" folder anywhere in this project. Open the terminal in the sat-workbook folder and run it again.');
  }
  if (found.length > 1) {
    console.log("Note: I found more than one question bank folder:");
    for (const f of found) console.log("  " + path.relative(ROOT, f));
    console.log("Using the most recently edited one. To pick another, add  --bank=folder/path  to the command.");
  }
  return found[0];
}

// ---------- Supabase ----------

function readEnv() {
  const env = { ...process.env };
  for (const name of [".env.local", ".env"]) {
    const file = path.join(ROOT, name);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!match || match[1] in env) continue;
      env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  }
  return env;
}

async function connect() {
  const env = readEnv();
  const url = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
  const keyName = Object.keys(env).find(
    (k) => /SERVICE_ROLE|SUPABASE_SECRET/i.test(k) && !/^NEXT_PUBLIC_/.test(k) && env[k]
  );
  if (!url) fail("I couldn't find NEXT_PUBLIC_SUPABASE_URL in .env.local.");
  if (!keyName) {
    fail(
      "I couldn't find the Supabase service role key in .env.local.\n" +
        "This script needs it to update every student's rows at once.\n" +
        "In Supabase: Project Settings -> API keys -> service_role (secret).\n" +
        "Add this line to .env.local, then run the script again:\n\n" +
        "  SUPABASE_SERVICE_ROLE_KEY=paste-the-key-here"
    );
  }
  let createClient;
  try {
    ({ createClient } = await import("@supabase/supabase-js"));
  } catch {
    fail("Couldn't load @supabase/supabase-js. Run this from the sat-workbook folder (and run `npm install` first if needed).");
  }
  return createClient(url, env[keyName], { auth: { persistSession: false } });
}

// Every distinct question id in a table, with how many rows each has.
async function savedIdCounts(db, table) {
  const counts = new Map();
  let after = null;
  for (;;) {
    let query = db.from(table).select(ID_COLUMN).order(ID_COLUMN, { ascending: true }).limit(1000);
    if (after !== null) query = query.gt(ID_COLUMN, after);
    const { data, error } = await query;
    if (error) fail(`Couldn't read the "${table}" table: ${error.message}`);
    const rows = (data || []).filter((r) => r[ID_COLUMN] !== null && r[ID_COLUMN] !== undefined);
    if (rows.length === 0) break;
    const last = rows[rows.length - 1][ID_COLUMN];
    for (const row of rows) {
      // The last id on a page may be cut off mid-way, so count it exactly below.
      if (row[ID_COLUMN] !== last) counts.set(row[ID_COLUMN], (counts.get(row[ID_COLUMN]) || 0) + 1);
    }
    const exact = await db.from(table).select(ID_COLUMN, { count: "exact", head: true }).eq(ID_COLUMN, last);
    if (exact.error) fail(`Couldn't read the "${table}" table: ${exact.error.message}`);
    counts.set(last, exact.count ?? 0);
    after = last;
  }
  return counts;
}

// ---------- main ----------

async function main() {
  const bankDir = chooseBankDir();
  try {
    git(["rev-parse", "--git-dir"]);
  } catch {
    fail("This folder isn't a git project, so there's no history to look through.");
  }

  // 1. The bank as it is right now.
  console.log(`Reading the current question bank (${path.relative(ROOT, bankDir)})...`);
  const currentIds = new Set();
  const currentByText = new Map(); // fingerprint -> [ids]
  for (const file of listFiles(bankDir, /\.(js|mjs)$/)) {
    const questions = await loadQuestionsFromSource(fs.readFileSync(file, "utf8"));
    if (questions === null) {
      fail(`I couldn't read ${path.relative(ROOT, file)}. It may have a typo (a missing comma or bracket). Fix that and run again.`);
    }
    for (const q of questions) {
      currentIds.add(q.id);
      const key = fingerprint(q.text);
      if (!currentByText.has(key)) currentByText.set(key, []);
      if (!currentByText.get(key).includes(q.id)) currentByText.get(key).push(q.id);
    }
  }
  console.log(`  ${currentIds.size} questions in the bank.`);

  // 2. Which ids have saved work, and which of those no longer exist.
  console.log("Checking saved student work in Supabase...");
  const db = await connect();
  const counts = {};
  for (const table of TABLES) counts[table] = await savedIdCounts(db, table);
  const orphans = new Set();
  for (const table of TABLES) {
    for (const id of counts[table].keys()) if (!currentIds.has(id)) orphans.add(id);
  }
  const rowsFor = (id) => TABLES.map((t) => `${counts[t].get(id) || 0} ${t}`).join(", ");

  if (orphans.size === 0) {
    console.log("\nAll saved work is connected to a question in the bank. Nothing to fix.");
    return;
  }
  console.log(`  ${orphans.size} saved id(s) are not in the bank anymore. Looking them up in the history...`);

  // 3. Find what each of those questions said, newest version first.
  const lastSeen = new Map(); // old id -> { text, siblings:Set, commit }
  // Look through every saved version of any file in a "data" folder, so questions
  // are still found if the folder was moved at some point.
  const log = git(["-c", "core.quotepath=off", "log", "--format=@%H", "--name-only"]);
  let commit = null;
  const unreadable = new Set();
  outer: for (const line of log.split("\n")) {
    if (line.startsWith("@")) {
      commit = line.slice(1);
      continue;
    }
    const file = line.trim();
    if (!file || !/\.(js|mjs)$/.test(file) || !/(^|\/)data\//.test(file)) continue;
    let source;
    try {
      source = git(["show", `${commit}:${file}`]);
    } catch {
      continue; // file was deleted in this commit
    }
    const wanted = [...orphans].filter((id) => !lastSeen.has(id) && source.includes(id));
    if (wanted.length === 0) continue;
    const questions = await loadQuestionsFromSource(source);
    if (questions === null) {
      unreadable.add(file);
      continue;
    }
    const siblings = new Set(questions.map((q) => q.id));
    for (const q of questions) {
      if (orphans.has(q.id) && !lastSeen.has(q.id)) {
        lastSeen.set(q.id, { text: q.text, siblings, commit });
      }
    }
    if (lastSeen.size === orphans.size) break outer;
  }

  // 4. Match each old id to the question with the same text today.
  const renames = []; // { from, to }
  const manual = []; // { id, reason }
  for (const id of [...orphans].sort()) {
    const past = lastSeen.get(id);
    if (!past) {
      manual.push({ id, reason: "never found in the question files' history" });
      continue;
    }
    // A question that sat next to the old one in the same file is a different question.
    const candidates = (currentByText.get(fingerprint(past.text)) || []).filter((c) => !past.siblings.has(c));
    if (candidates.length === 1) renames.push({ from: id, to: candidates[0], text: past.text });
    else if (candidates.length > 1) {
      manual.push({ id, reason: `same text as several questions (${candidates.join(", ")}): "${preview(past.text)}"` });
    } else {
      manual.push({ id, reason: `the question text was changed or the question was removed: "${preview(past.text)}"` });
    }
  }

  // 5. Report.
  if (renames.length > 0) {
    console.log(`\nRenames I can fix (${renames.length}):\n`);
    for (const r of renames) {
      console.log(`  ${r.from}  ->  ${r.to}   [${rowsFor(r.from)}]`);
      console.log(`      ${preview(r.text)}`);
    }
  }
  if (manual.length > 0) {
    console.log(`\nCouldn't match automatically (${manual.length}) - these are left untouched:\n`);
    for (const m of manual) console.log(`  ${m.id}   [${rowsFor(m.id)}]\n      ${m.reason}`);
  }
  if (unreadable.size > 0) {
    console.log(`\n(Skipped some old file versions I couldn't read: ${[...unreadable].join(", ")})`);
  }

  // Other files (quizzes, classroom lessons) that still mention an old id.
  const stale = [];
  const oldIds = renames.map((r) => r.from);
  if (oldIds.length > 0) {
    for (const dir of ["data", "app", "components", "lib", "src"]) {
      const full = path.join(ROOT, dir);
      if (!fs.existsSync(full)) continue;
      for (const file of listFiles(full)) {
        const source = fs.readFileSync(file, "utf8");
        const hits = oldIds.filter((id) => new RegExp(`["'\`]${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'\`]`).test(source));
        if (hits.length > 0) stale.push({ file: path.relative(ROOT, file), hits });
      }
    }
  }
  if (stale.length > 0) {
    console.log("\nThese files still use an old id and need the new one typed in:\n");
    for (const s of stale) console.log(`  ${s.file}: ${s.hits.join(", ")}`);
  }

  if (renames.length === 0) {
    console.log("\nNothing I can fix automatically.");
    return;
  }
  if (CHECK_ONLY) {
    console.log("\nCheck only - nothing was changed.");
    return;
  }

  // 6. Confirm, then update.
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(`\nUpdate the database for these ${renames.length} rename(s)? Type yes to continue: `)).trim().toLowerCase();
  rl.close();
  if (answer !== "yes" && answer !== "y") {
    console.log("Stopped. Nothing was changed.");
    return;
  }

  const record = { ranAt: new Date().toISOString(), renames: [], skippedNotes: [] };
  for (const r of renames) {
    const done = { from: r.from, to: r.to };
    for (const table of TABLES) {
      let { error, count } = await db
        .from(table)
        .update({ [ID_COLUMN]: r.to }, { count: "exact" })
        .eq(ID_COLUMN, r.from);
      if (error && error.code === "23505" && table === "notes") {
        // A student already has a note under the new id too. Move the notes that
        // can move and leave the clashing ones exactly where they are.
        count = 0;
        const existing = await db.from(table).select("student_id").eq(ID_COLUMN, r.from);
        if (existing.error) fail(`Stopped while updating ${table}: ${existing.error.message}`);
        for (const row of existing.data || []) {
          const one = await db
            .from(table)
            .update({ [ID_COLUMN]: r.to })
            .eq(ID_COLUMN, r.from)
            .eq("student_id", row.student_id);
          if (one.error) record.skippedNotes.push({ from: r.from, to: r.to, student_id: row.student_id });
          else count += 1;
        }
        error = null;
      }
      if (error) {
        fs.writeFileSync(path.join(ROOT, "scripts", "id-renames-partial.json"), JSON.stringify(record, null, 2));
        fail(`Stopped while updating ${table} for ${r.from}: ${error.message}\nWhat was already done is saved in scripts/id-renames-partial.json. It is safe to run the script again.`);
      }
      done[table] = count ?? 0;
    }
    record.renames.push(done);
    console.log(`  ${r.from} -> ${r.to}: ${TABLES.map((t) => `${done[t]} ${t}`).join(", ")}`);
  }

  const stamp = record.ranAt.replace(/[:.]/g, "-");
  const recordFile = path.join("scripts", `id-renames-${stamp}.json`);
  fs.mkdirSync(path.join(ROOT, "scripts"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, recordFile), JSON.stringify(record, null, 2));
  console.log(`\nDone. A record of what changed is saved in ${recordFile}.`);
  if (record.skippedNotes.length > 0) {
    console.log(`${record.skippedNotes.length} note(s) were left alone because the student already has a note on the renamed question.`);
  }
}

main().catch((error) => fail("Something went wrong: " + (error?.message || error)));
