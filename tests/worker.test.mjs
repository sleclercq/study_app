// Tests of the quizzes made from photos: the shared rules (web/quizzes.js) and
// the Worker (worker/), with a local SQLite for D1 and a fake Claude.
// Run with: node --test tests/

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import * as engine from "../web/engine.js";
import * as quizzes from "../web/quizzes.js";
import { draftFrom, requestFor, schemaFor } from "../worker/generate.js";
import worker from "../worker/index.js";
import { startFakeClaude } from "../tools/fake_claude.mjs";

const MIGRATION = readFileSync(new URL("../migrations/0001_quizzes.sql", import.meta.url), "utf8");
const PHOTO = "/9j/PHOTO-SECRETE";

/** The few methods of D1 the Worker uses, on an in-memory SQLite. */
function fakeD1() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(MIGRATION);
  const prepare = (sql, args = []) => ({
    bind: (...values) => prepare(sql, values),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => sqlite.prepare(sql).run(...args),
  });
  return { sqlite, prepare, batch: (statements) => Promise.all(statements.map((s) => s.all())) };
}

const environment = (extra = {}) => ({
  DB: fakeD1(), ANTHROPIC_API_KEY: "test", LOCAL_DEV: "1",
  ASSETS: { fetch: async () => new Response("site") }, ...extra,
});

function call(env, method, path, body, { type = "application/json" } = {}) {
  return worker.fetch(new Request(`https://e.example${path}`, {
    method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: body === undefined ? {} : { "Content-Type": type },
  }), env);
}

const FORM = { level: "4e", subject: "histoire", kind: "qcm", chapter: "Les Lumières", section: "I. Les idées", context: "" };
const question = (source, canonical = "oui") => ({ source, canonical, wrong: ["a", "b", "c", "d"], explanation: "" });

const publish = (env, entries, { form = FORM, slug = null, draft_id = crypto.randomUUID() } = {}) =>
  call(env, "POST", "/api/quizzes", { draft_id, slug, form, entries });
const listed = async (env) => (await (await call(env, "GET", "/api/quizzes")).json()).quizzes;

async function generated(env, body = {}) {
  const response = await call(env, "POST", "/api/generate", { form: FORM, slug: null, photos: [PHOTO], ...body });
  if (response.status !== 200) return { status: response.status, ...(await response.json()) };
  return (await response.text()).trim().split("\n").map((line) => JSON.parse(line)).at(-1);
}

test("checkForm: only the current years, vocabulary only for a language", () => {
  assert.deepEqual(quizzes.checkForm({ ...FORM, chapter: "  Les   Lumières " }), FORM);
  for (const wrong of [{ level: "5e" }, { subject: "cuisine" }, { kind: "vocab" }, { kind: "schema" },
    { chapter: " " }, { section: "" }, { section: "x".repeat(61) }, { context: "x".repeat(501) }]) {
    assert.throws(() => quizzes.checkForm({ ...FORM, ...wrong }), quizzes.QuizError, JSON.stringify(wrong));
  }
  assert.equal(quizzes.checkForm({ ...FORM, subject: "latin", kind: "vocab" }).kind, "vocab");
});

test("cleanEntry: a question that could not be played is refused", () => {
  assert.equal(quizzes.cleanEntry("qcm", question("Q ?")).type, "cours");
  assert.equal(quizzes.cleanEntry("qcm", { ...question("Q ?"), wrong: ["a", "b", "c"] }), null);
  assert.equal(quizzes.cleanEntry("qcm", { ...question("Q ?"), wrong: ["a", "b", "c", "Oui"] }), null, "same as the answer");
  assert.equal(quizzes.cleanEntry("flashcard", { source: "Q ?", canonical: "  " }), null);
  assert.deepEqual(quizzes.cleanEntry("vocab", {
    source: "la  pomme", canonical: "der Apfel", alt_source: [], alt_target: ["Apfel", "Apfel", "der Apfel", ""], doubt: "x",
  }), { source: "la pomme", canonical: "der Apfel", alt_target: ["Apfel"] });
});

test("a made quiz plays like an exercise of data/", () => {
  const about = { slug: "quiz_x", level: "4e", subject: "allemand", kind: "vocab", chapter: "Le sport" };
  const quiz = quizzes.quizExercise(about, [
    { theme: "Les sports", entries: [{ source: "jouer", canonical: "spielen" }] },
    { theme: "Les lieux", entries: [{ source: "le stade", canonical: "das Stadion" }] },
    { theme: "les sports", entries: [{ source: "gagner", canonical: "gewinnen" }, { source: "jouer", canonical: "spielen" }] },
  ]);
  assert.deepEqual(quiz.words.map((w) => `${w.theme}/${w.source}`), ["Les sports/jouer", "Les sports/gagner", "Les lieux/le stade"]);
  const [first] = engine.buildVocabQuestions(quiz, null, engine.DIRECTION_FORWARD);
  assert.equal(first.prompt, "Traduis en allemand : « jouer »");
  assert.equal(first.answer_lang, "de");
  const file = { slug: "quiz_x" };
  assert.deepEqual(quizzes.mergeCatalog([file], [quiz, { slug: "other" }]), [file, { slug: "other" }]);
});

test("the request: photos first, a strict schema, the student's context", () => {
  const request = requestFor({ ...FORM, context: "seulement la partie B" }, [PHOTO, PHOTO]);
  assert.equal(request.model, "claude-opus-5-5");
  assert.deepEqual(request.messages[0].content.map((block) => block.type), ["image", "image", "text"]);
  assert.match(request.messages[0].content[2].text, /Les Lumières[^]*seulement la partie B[^]*2 photos/);
  const strict = (schema) => {
    if (schema.type === "object") {
      assert.equal(schema.additionalProperties, false);
      assert.deepEqual(schema.required, Object.keys(schema.properties));
      Object.values(schema.properties).forEach(strict);
    } else if (schema.type === "array") strict(schema.items);
  };
  for (const { id } of quizzes.QUIZ_KINDS) strict(schemaFor(id));
});

test("draftFrom: doubts point at the right entry, bad and repeated ones go", () => {
  const raw = (source, doubt = "") => ({ source, canonical: "oui", wrong: { a: "1", b: "2", c: "3", d: "4" }, explanation: "", doubt });
  const draft = draftFrom("qcm", { entries: [raw("A ?"), raw(""), raw("A ?"), raw("B ?", "mal lisible")], unreadable: [" ", "le bas"] });
  assert.deepEqual(draft.entries.map((e) => e.source), ["A ?", "B ?"]);
  assert.deepEqual(draft.doubts, [{ index: 1, reason: "mal lisible" }]);
  assert.deepEqual([draft.unreadable, draft.dropped], [["le bas"], 1]);
  assert.ok(!("doubt" in draft.entries[1]));
});

test("generate, then publish; nothing of the photos is stored", async () => {
  const claude = await startFakeClaude();
  const env = environment({ ANTHROPIC_BASE_URL: claude.url });
  const { type, draft } = await generated(env);
  assert.equal(type, "done");
  assert.equal(draft.entries.length, 3);
  assert.equal(draft.doubts[0].index, 1);
  assert.equal(claude.requests[0].messages[0].content[0].source.data, PHOTO);
  assert.equal(claude.requests[0].fallbacks, "default");
  assert.deepEqual(await listed(env), [], "a draft is not stored");

  assert.equal((await publish(env, draft.entries, { draft_id: draft.id })).status, 200);
  const [quiz] = await listed(env);
  assert.equal(quiz.name, "Histoire - Les Lumières : QCM");
  assert.equal(quiz.words.length, 3);
  assert.equal(engine.buildQcmQuestions(quiz)[0].choices.length, 5);

  const tables = ["quizzes", "sections", "usage"].map((name) => env.DB.sqlite.prepare(`SELECT * FROM ${name}`).all());
  const stored = JSON.stringify(tables);
  for (const secret of ["SECRETE", "mal lisible", "flou"]) assert.ok(!stored.includes(secret), secret);
  claude.close();
});

test("publish: again changes nothing, a part is added, repeats are left out", async () => {
  const env = environment();
  const draft_id = crypto.randomUUID();
  const first = await (await publish(env, [question("A ?"), question("B ?")], { draft_id })).json();
  const again = await (await publish(env, [question("A ?"), question("B ?")], { draft_id })).json();
  assert.deepEqual([first.added, again.added, again.slug], [2, 0, first.slug]);

  const part = { form: { section: "II. Les salons", level: "1re" }, slug: first.slug };
  assert.equal((await (await publish(env, [question("B ?"), question("C ?")], part)).json()).added, 1);
  const all = await listed(env);
  assert.equal(all.length, 1);
  assert.equal(all[0].level, "4e", "the quiz keeps its year");
  assert.deepEqual(all[0].words.map((w) => `${w.theme} ${w.source}`), ["I. Les idées A ?", "I. Les idées B ?", "II. Les salons C ?"]);
  assert.equal((await publish(env, [question("C ?")], part)).status, 400, "nothing new");
});

test("publish refuses what the site could not play", async () => {
  const env = environment();
  for (const entries of [[], "x", [null], [{ ...question("A ?"), wrong: ["a"] }], Array(151).fill(question("A ?"))]) {
    assert.equal((await publish(env, entries)).status, 400);
  }
  assert.equal((await publish(env, [question("A ?")], { draft_id: "1" })).status, 400);
  assert.equal((await publish(env, [question("A ?")], { slug: "quiz_inconnu" })).status, 400);
  assert.deepEqual(await listed(env), []);
});

test("delete hides the quiz and keeps its content", async () => {
  const env = environment();
  const { slug } = await (await publish(env, [question("A ?")])).json();
  assert.equal((await call(env, "DELETE", `/api/quizzes/${slug}`)).status, 200);
  assert.deepEqual(await listed(env), []);
  assert.equal((await publish(env, [question("B ?")], { slug })).status, 400);
  env.DB.sqlite.exec("UPDATE quizzes SET deleted_at = NULL");
  assert.equal((await listed(env)).length, 1);
});

test("photos: JPEG only, at least one, eight at most", async () => {
  const env = environment();
  for (const photos of [[], undefined, ["iVBORw0"], [42], Array(9).fill(PHOTO), [`/9j/${"A".repeat(4_000_001)}`]]) {
    assert.equal((await generated(env, { photos })).status, 400);
  }
});

test("the daily limit, and a failure of the API that does not count", async () => {
  let status = 500;
  const claude = await startFakeClaude({ answer: () => ({ status }) });
  const env = environment({ ANTHROPIC_BASE_URL: claude.url });
  const log = console.error;
  console.error = () => {};
  assert.equal((await generated(env)).type, "error");
  console.error = log;
  status = 200;
  for (let i = 0; i < 10; i++) assert.equal((await generated(env)).type, "done");
  const refused = await generated(env);
  assert.equal(refused.status, 429);
  assert.equal(claude.requests.length, 11);
  claude.close();
});

test("a refusal, a cut answer and an empty one are explained to the child", async () => {
  let reply;
  const claude = await startFakeClaude({ answer: () => reply });
  const env = environment({ ANTHROPIC_BASE_URL: claude.url });
  for (const [answer, words] of [
    [{ stop_reason: "refusal", output: "" }, /pas voulu/],
    [{ stop_reason: "max_tokens", output: "{\"entries\": [" }, /moins de photos/],
    [{ output: { entries: [], unreadable: ["C'est un chat."] } }, /C'est un chat/],
  ]) {
    reply = answer;
    const { type, message } = await generated(env);
    assert.equal(type, "error");
    assert.match(message, words);
  }
  claude.close();
});

test("access: the home addresses, without a certificate", async () => {
  const status = async (ip, HOME_IPS) => (await worker.fetch(
    new Request("https://e.example/api/quizzes", { headers: ip ? { "CF-Connecting-IP": ip } : {} }),
    environment({ LOCAL_DEV: undefined, HOME_IPS }),
  )).status;
  const homes = "192.0.2.1, 2001:db8:0:1::/64";
  for (const ip of ["192.0.2.1", "2001:db8:0:1:aaaa:bbbb:cccc:dddd", "2001:DB8::1:0:0:0:5", "2001:0db8:0000:0001::9"]) {
    assert.equal(await status(ip, homes), 200, ip);
  }
  for (const ip of ["192.0.2.10", "192.0.2.2", "2001:db8:0:2::5", "2001:db8::1", "::1", "", null]) {
    assert.equal(await status(ip, homes), 403, String(ip));
  }
  for (const none of [undefined, "", " , "]) assert.equal(await status("192.0.2.1", none), 403);
  assert.equal(await status(null, ""), 403);
});

test("access: a verified certificate for the API, and JSON only", async () => {
  const env = environment({ LOCAL_DEV: undefined });
  assert.equal((await call(env, "GET", "/api/quizzes")).status, 403);
  const request = new Request("https://e.example/api/quizzes");
  for (const [certVerified, status] of [["SUCCESS", 200], ["FAILED:certificate revoked", 403], ["NONE", 403]]) {
    Object.defineProperty(request, "cf", { value: { tlsClientAuth: { certVerified } }, configurable: true });
    assert.equal((await worker.fetch(request, env)).status, status, certVerified);
  }
  assert.equal(await (await call(env, "GET", "/index.html")).text(), "site");
  const open = environment();
  assert.equal((await call(open, "POST", "/api/quizzes", {}, { type: "text/plain" })).status, 400);
  assert.equal((await call(open, "GET", "/api/autre")).status, 404);
  assert.equal((await call(environment({ ANTHROPIC_API_KEY: "" }), "POST", "/api/generate", {})).status, 503);
});
