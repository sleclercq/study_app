// Tests of web/engine.js: question builders on the real files of data/, and
// the rules of the progressive mode (same as db.py).
// Run with: node --test tests/

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as engine from "../web/engine.js";

const DATA = fileURLToPath(new URL("../data/", import.meta.url));

/** Every exercise file, with the rule of the build: folders starting with "_" skipped. */
function loadExercises(dir = DATA) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name.startsWith("_")) return [];
    if (statSync(path).isDirectory()) return loadExercises(path);
    return name.endsWith(".json") ? [JSON.parse(readFileSync(path, "utf8"))] : [];
  });
}

const exercises = loadExercises();
const bySlug = (slug) => exercises.find((e) => e.slug === slug);

const BUILDERS = {
  forms: (ex) => engine.buildFormsQuestions(ex),
  triple: (ex) => engine.buildTripleQuestions(ex),
  vocab: (ex) => engine.buildVocabQuestions(ex),
  leitner: (ex) => engine.buildVocabQuestions(ex),
  sentences: (ex) => engine.buildSentenceQuestions(ex),
  accord_pp: (ex) => engine.buildAccordQuestions(ex),
  qcm: (ex) => engine.buildQcmQuestions(ex, null, {}, { size: ex.words.length }),
  flashcard: (ex) => engine.buildFlashcardQuestions(ex, null, {}, { size: ex.words.length }),
  schema: (ex) => engine.buildSchemaQuestions(ex),
};

test("fill: template, fallback, unknown placeholder", () => {
  assert.equal(engine.fill("« {source} »", "x", { source: "aimer" }), "« aimer »");
  assert.equal(engine.fill("", "Traduis {source}", { source: "le père" }), "Traduis le père");
  assert.equal(engine.fill("{oops} {source}", "x", { source: "a" }), "{oops} {source}");
});

test("every exercise of data/ gives complete questions", () => {
  assert.ok(exercises.length >= 7);
  for (const exercise of exercises) {
    const questions = BUILDERS[exercise.kind](exercise);
    assert.ok(questions.length > 0, exercise.slug);
    for (const q of questions) {
      if (q.type === "english_irregular") {
        assert.ok(q.source && q.base && q.preterit && q.past_participle, `${exercise.slug}: ${q.source}`);
      } else if (q.type === "schema") {
        assert.ok(q.prompt && q.image && q.labels.length, exercise.slug);
      } else {
        assert.ok(q.prompt && q.answer, `${exercise.slug}: ${JSON.stringify(q)}`);
        assert.ok(!/\{\w*\}/.test(q.prompt), `${exercise.slug}: placeholder left in ${q.prompt}`);
      }
    }
  }
});

test("forms: the canonical question, then one per form", () => {
  const latin = bySlug("latin_verbs_present");
  const questions = engine.buildFormsQuestions(latin);
  assert.equal(questions.length, latin.words.length * 7);
  assert.equal(questions[0].prompt, "Comment dit-on « aimer » en latin ?");
  assert.equal(questions[0].answer, "amare");
  assert.equal(questions[1].prompt, "« aimer » - 1re pers. du singulier");
  assert.equal(questions[1].answer, "amo");
});

test("word selection: only the ticked words", () => {
  const latin = bySlug("latin_verbs_present");
  const keys = new Set([engine.wordKey(latin.words[2])]);
  const questions = engine.buildFormsQuestions(latin, keys);
  assert.equal(questions.length, 7);
  assert.ok(questions.every((q) => q.word_source === latin.words[2].source));
});

test("vocab: one way, the other, or both, with the synonyms", () => {
  const carnet = bySlug("allemand_carnet");
  const n = carnet.words.filter((w) => w.canonical).length;
  assert.equal(engine.buildVocabQuestions(carnet, null, engine.DIRECTION_FORWARD).length, n);
  assert.equal(engine.buildVocabQuestions(carnet, null, engine.DIRECTION_REVERSE).length, n);
  assert.equal(engine.buildVocabQuestions(carnet, null, engine.DIRECTION_MIXED).length, 2 * n);

  const [forward] = engine.buildVocabQuestions(carnet, null, engine.DIRECTION_FORWARD);
  assert.equal(forward.prompt, "Traduis en allemand : « le tennis »");
  assert.deepEqual(forward.accepted, ["Tennis", "das Tennis"]);
  assert.equal(forward.answer_lang, "de");
  const [reverse] = engine.buildVocabQuestions(carnet, null, engine.DIRECTION_REVERSE);
  assert.equal(reverse.answer, "le tennis");
  assert.equal(reverse.answer_lang, "fr");
});

test("triple and accord: the forms become fields and grammar", () => {
  const [be] = engine.buildTripleQuestions(bySlug("english_irregular_verbs"));
  assert.deepEqual([be.base, be.preterit, be.past_participle], ["be", "was/were", "been"]);

  const accord = engine.buildAccordQuestions(bySlug("accord_participe_passe"));
  assert.equal(accord.length, 200);
  const cases = new Set(accord.map((q) => q.case));
  assert.deepEqual([...cases].sort(), ["avec_etre", "avoir_cod_apres", "avoir_cod_avant", "sans_auxiliaire"]);
  assert.ok(accord.filter((q) => q.case === "avoir_cod_avant").every((q) => q.cod));
});

test("accord: two « les », only the pronoun before the verb is the COD", () => {
  const tokens = engine.accordTokens("Ces jouets, les enfants les ont _____ (casser).");
  assert.deepEqual(tokens.map((t) => t.raw).slice(0, 6), ["Ces", "jouets", "les", "enfants", "les", "ont"]);
  const expected = engine.codIndices(tokens, "les");
  assert.deepEqual(expected, [4]);
  // ok decides the score (1, or 0.5 when the participle is right but not the COD),
  // marks the colours: the article is never "missed" once the pronoun is tapped.
  const tap = (...indices) => {
    const { ok, marks } = engine.checkCod(expected, new Set(indices));
    return { ok, marks: Object.fromEntries(marks) };
  };
  assert.deepEqual(tap(4), { ok: true, marks: { 4: "right" } });
  assert.deepEqual(tap(2), { ok: false, marks: { 2: "wrong", 4: "missed" } });
  assert.deepEqual(tap(2, 4), { ok: false, marks: { 2: "wrong", 4: "right" } });
  assert.deepEqual(tap(), { ok: false, marks: { 4: "missed" } });
});

test("accord: a COD of several words is found as a whole, before the blank only", () => {
  const tokens = engine.accordTokens("Quelles victoires les chevaliers ont-ils _____ (remporter) ?");
  const expected = engine.codIndices(tokens, "Quelles victoires");
  assert.deepEqual(expected, [0, 1]);
  assert.equal(engine.checkCod(expected, new Set([0])).ok, false);
  assert.equal(engine.checkCod(expected, new Set([1, 0])).ok, true);
  assert.deepEqual(engine.codIndices(tokens, "quelles victoires"), []);    // case kept
  // Words after the blank, or no COD to find: nothing can be right.
  assert.deepEqual(engine.codIndices(engine.accordTokens("Ils ont _____ (voir) les films."), "les"), []);
  assert.equal(engine.checkCod([], new Set()).ok, false);
});

test("accord: every avoir_cod_avant sentence of data/ has its __cod__ before the blank", () => {
  let checked = 0;
  for (const exercise of exercises.filter((e) => e.kind === "accord_pp")) {
    for (const q of engine.buildAccordQuestions(exercise)) {
      if (q.case !== "avoir_cod_avant") continue;
      const indices = engine.codIndices(engine.accordTokens(q.prompt), q.cod);
      assert.equal(indices.length, q.cod.split(/\s+/).filter(Boolean).length,
        `${exercise.slug}: COD « ${q.cod} » not found before the blank of « ${q.prompt} »`);
      checked++;
    }
  }
  assert.ok(checked > 0);
});

// ---------------------------------------------------------------------------
// Progressive mode
// ---------------------------------------------------------------------------

const { RESULT_FIRST: FIRST, RESULT_HINT: HINT, RESULT_MISSED: MISSED } = engine;

test("nextBox: the table of db.next_box", () => {
  const expected = {
    0: [5, 2, 1],
    1: [2, 1, 1],
    2: [3, 2, 1],
    3: [4, 2, 1],
    4: [5, 3, 1],
    5: [5, 4, 1],
  };
  for (const [box, [first, hint, missed]] of Object.entries(expected)) {
    assert.equal(engine.nextBox(Number(box), FIRST), first, `box ${box} first`);
    assert.equal(engine.nextBox(Number(box), HINT), hint, `box ${box} hint`);
    assert.equal(engine.nextBox(Number(box), MISSED), missed, `box ${box} missed`);
  }
  assert.equal(engine.resultOf(1, true), FIRST);
  assert.equal(engine.resultOf(3, true), HINT);
  assert.equal(engine.resultOf(3, false), MISSED);
});

test("dates: local day, days added across months and years", () => {
  assert.equal(engine.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(engine.addDays("2026-10-25", 60), "2026-12-24");
  const d = new Date(2026, 9, 4, 23, 30, 5);
  assert.equal(engine.localDate(d), "2026-10-04");
  assert.equal(engine.localStamp(d), "2026-10-04T23:30:05");
});

const rattrapage = bySlug("allemand_rattrapage");
const words = rattrapage.words.filter((w) => w.canonical);
const fixedRng = () => 0.5;

test("first session: 10 new words, in textbook order, asked as a test", () => {
  const questions = engine.buildProgressiveQuestions(rattrapage, {}, { today: "2026-10-04", rng: fixedRng });
  assert.equal(questions.length, engine.NEW_WORDS_FIRST_CAP);
  const firstTen = new Set(words.slice(0, 10).map(engine.wordKey));
  assert.ok(questions.every((q) => firstTen.has(q.word_key) && q.box === 0 && q.direction === engine.DIRECTION_FORWARD));
});

test("recordProgress: a new word found at once is acquired, otherwise learnt", () => {
  const progress = {};
  const at = { today: "2026-10-04", now: "2026-10-04T18:00:00" };
  const [a, b, c] = words.map(engine.wordKey);
  assert.equal(engine.recordProgress(progress, a, FIRST, at), 5);
  assert.equal(engine.recordProgress(progress, b, HINT, at), 2);
  assert.equal(engine.recordProgress(progress, c, MISSED, at), 1);
  assert.deepEqual(progress[a], { box: 5, due: "2026-12-03", seen: 1, first_known: 1, first_seen: at.now, last_seen: at.now });
  assert.equal(progress[b].due, "2026-10-05");
  assert.equal(progress[c].due, "2026-10-04");

  engine.recordProgress(progress, c, FIRST, { today: "2026-10-04", now: "2026-10-04T18:05:00" });
  assert.deepEqual(progress[c], { box: 2, due: "2026-10-05", seen: 2, first_known: 0, first_seen: at.now, last_seen: "2026-10-04T18:05:00" });
});

test("a session: due words first (weakest box first), then new ones; box 1 asked German -> French", () => {
  const progress = {};
  const stamp = (i) => `2026-10-01T10:00:${String(i).padStart(2, "0")}`;
  // 12 words met: 4 known at once (box 5, due in 60 days), 8 to learn (box 1, due now).
  words.slice(0, 12).forEach((w, i) => {
    engine.recordProgress(progress, engine.wordKey(w), i < 4 ? FIRST : MISSED, { today: "2026-10-01", now: stamp(i) });
  });
  const questions = engine.buildProgressiveQuestions(rattrapage, progress, { today: "2026-10-04", rng: fixedRng });
  const due = questions.filter((q) => q.box === 1);
  const fresh = questions.filter((q) => q.box === 0);
  assert.equal(due.length, 8);
  assert.ok(due.every((q) => q.direction === engine.DIRECTION_REVERSE));
  // 12 words met, 4 known: cap = 8 + round(12 * 4/12) = 12 new words.
  assert.equal(fresh.length, 12);
  assert.ok(fresh.every((q) => q.direction === engine.DIRECTION_FORWARD));
  assert.equal(questions.length, 20);
});

test("the pace of new words rounds like Python (halves to even)", () => {
  const progress = {};
  // 16 words met, 6 known at once: 12 * 6/16 = 4.5 -> 4 (Python) -> cap 12.
  words.slice(0, 16).forEach((w, i) => {
    engine.recordProgress(progress, engine.wordKey(w), i < 6 ? FIRST : HINT, {
      today: "2026-10-01", now: `2026-10-01T10:00:${String(i).padStart(2, "0")}`,
    });
  });
  assert.equal(engine.newWordCap(rattrapage, progress), 12);
  assert.equal(engine.roundHalfEven(4.5), 4);
  assert.equal(engine.roundHalfEven(5.5), 6);
  assert.equal(engine.roundHalfEven(4.4), 4);
});

test("progressStats: acquired, learning, unseen, due, next theme", () => {
  const progress = {};
  words.slice(0, 3).forEach((w, i) => {
    engine.recordProgress(progress, engine.wordKey(w), [FIRST, HINT, MISSED][i], { today: "2026-10-04", now: "2026-10-04T18:00:00" });
  });
  const stats = engine.progressStats(rattrapage, progress, "2026-10-04");
  assert.equal(stats.total, words.length);
  assert.equal(stats.acquired, 1);
  assert.equal(stats.learning, 2);
  assert.equal(stats.unseen, words.length - 3);
  assert.equal(stats.due, 1);              // the missed one comes back today
  assert.equal(stats.tested, 3);
  assert.equal(stats.known_at_test, 1);
  assert.equal(stats.next_theme, words[3].theme);
});

test("nothing due and every word met: no session", () => {
  const tiny = { ...rattrapage, words: words.slice(0, 3) };
  const progress = {};
  for (const w of tiny.words) engine.recordProgress(progress, engine.wordKey(w), FIRST, { today: "2026-10-04", now: "2026-10-04T18:00:00" });
  assert.deepEqual(engine.buildProgressiveQuestions(tiny, progress, { today: "2026-10-05" }), []);
});

// ---------------------------------------------------------------------------
// QCM
// ---------------------------------------------------------------------------

const qcms = exercises.filter((e) => e.kind === "qcm");

test("qcm: five different choices, exactly one right, the right one being canonical", () => {
  assert.ok(qcms.length >= 1);
  for (const exercise of qcms) {
    for (const q of engine.buildQcmQuestions(exercise, null, {}, { size: exercise.words.length })) {
      assert.equal(q.choices.length, 5, q.prompt);
      assert.equal(new Set(q.choices.map((c) => c.text.trim())).size, 5, q.prompt);
      const right = q.choices.filter((c) => c.right);
      assert.equal(right.length, 1, q.prompt);
      assert.equal(right[0].text, q.answer);
      assert.ok(engine.QCM_TYPES.includes(q.qcm_type), q.qcm_type);
      if (q.qcm_type === "resultat") assert.ok(q.code, q.prompt);
      if (q.qcm_type === "code") assert.ok(q.output, q.prompt);
    }
  }
});

test("qcm: every question has its own key (same wording, different code)", () => {
  for (const exercise of qcms) {
    const keys = exercise.words.map(engine.wordKey);
    assert.equal(new Set(keys).size, keys.length, exercise.slug);
  }
  // Words of the other kinds have no code: their key, hence their history, is unchanged.
  assert.equal(engine.wordKey({ source: "le père", canonical: "der Vater" }), "le père\u001fder Vater");
});

test("qcm with a picture: shown with the question, part of its key, hash of the build left out", () => {
  const word = { source: "Ce circuit est…", canonical: "En série", wrong: ["a", "b", "c", "d"], image: "circuits/a.svg", image_alt: "Un circuit" };
  const [q] = engine.buildQcmQuestions({ kind: "qcm", words: [word] }, null, {}, { size: 1 });
  assert.equal(q.image, "circuits/a.svg");
  assert.equal(q.image_alt, "Un circuit");
  const other = { ...word, image: "circuits/b.svg" };
  assert.notEqual(engine.wordKey(word), engine.wordKey(other));
  assert.equal(engine.wordKey({ ...word, image: "circuits/a.svg?v=0123456789" }), engine.wordKey(word));
  // Without a picture, nothing changes: the history of the other QCM is kept.
  const [plain] = engine.buildQcmQuestions({ kind: "qcm", words: [{ ...word, image: undefined }] }, null, {}, { size: 1 });
  assert.equal(plain.image, "");
  assert.equal(engine.wordKey({ source: "s", canonical: "c", code: "x" }), "s\u001fc\u001fx\u001f");
});

test("qcm draw: missed questions first (half a series at most), then unseen, then the least asked", () => {
  const words = Array.from({ length: 40 }, (_, i) => ({ source: `q${i}`, canonical: "a", wrong: ["b", "c", "d", "e"], code: `print(${i})` }));
  const exercise = { kind: "qcm", words };
  const keys = words.map(engine.wordKey);
  const progress = {};
  keys.slice(0, 12).forEach((key) => engine.recordQcm(progress, key, false, { now: "2026-10-12T20:00:00" }));
  keys.slice(12, 30).forEach((key) => engine.recordQcm(progress, key, true, { now: "2026-10-12T20:00:00" }));
  const drawn = engine.buildQcmQuestions(exercise, null, progress, { size: 20 }).map((q) => q.word_key);
  assert.equal(drawn.length, 20);
  assert.equal(drawn.filter((key) => keys.slice(0, 12).includes(key)).length, 10);   // 10 of the 12 missed
  assert.equal(drawn.filter((key) => keys.slice(30).includes(key)).length, 10);      // all 10 unseen
  // Everything met: the 2 missed left, then the least asked.
  const again = engine.buildQcmQuestions(exercise, new Set(keys.slice(0, 30)), progress, { size: 20 }).map((q) => q.word_key);
  assert.ok(keys.slice(0, 12).every((key) => again.includes(key)));
});

test("qcm progress: seen, missed, last answer; stats per theme", () => {
  const progress = {};
  engine.recordQcm(progress, "k", false, { now: "2026-10-12T20:00:00" });
  engine.recordQcm(progress, "k", true, { now: "2026-10-12T20:05:00" });
  assert.deepEqual(progress.k, { seen: 2, missed: 1, last_ok: 1, last_seen: "2026-10-12T20:05:00" });
  const words = [{ source: "a", canonical: "1" }, { source: "b", canonical: "2" }, { source: "c", canonical: "3" }];
  const rows = {};
  engine.recordQcm(rows, engine.wordKey(words[0]), true);
  engine.recordQcm(rows, engine.wordKey(words[1]), false);
  assert.deepEqual(engine.qcmStats(words, rows), { total: 3, seen: 2, to_review: 1 });
});

// ---------------------------------------------------------------------------
// Flashcards
// ---------------------------------------------------------------------------

test("flashcard: every card of data/ has a question, an answer and its own key", () => {
  const decks = exercises.filter((e) => e.kind === "flashcard");
  assert.ok(decks.length >= 1);
  for (const exercise of decks) {
    const cards = engine.buildFlashcardQuestions(exercise, null, {}, { size: exercise.words.length });
    assert.equal(cards.length, exercise.words.length, exercise.slug);
    for (const card of cards) assert.ok(card.prompt.trim() && card.answer.trim() && card.theme, card.prompt);
    assert.equal(new Set(cards.map((card) => card.word_key)).size, cards.length, exercise.slug);
  }
});

test("flashcard: the cards not known come back in the next series, mixed with the others", () => {
  const words = Array.from({ length: 29 }, (_, i) => ({ theme: "Ch. 1", source: `q${i}`, canonical: `r${i}` }));
  const exercise = { kind: "flashcard", words };
  const keys = words.map(engine.wordKey);
  const progress = {};
  const first = engine.buildFlashcardQuestions(exercise, null, progress, { size: 20 }).map((q) => q.word_key);
  assert.equal(first.length, 20);
  // 6 not known, 14 known.
  const notKnown = first.slice(0, 6);
  first.forEach((key) => engine.recordQcm(progress, key, !notKnown.includes(key)));
  const second = engine.buildFlashcardQuestions(exercise, null, progress, { size: 20 }).map((q) => q.word_key);
  assert.ok(notKnown.every((key) => second.includes(key)));
  assert.ok(keys.filter((key) => !first.includes(key)).every((key) => second.includes(key)));   // the 9 never asked
  // Known the second time: no longer ahead of the others.
  second.forEach((key) => engine.recordQcm(progress, key, true));
  assert.equal(engine.qcmStats(words, progress).to_review, 0);
  // Mixed: over many draws, a card not known is not always first.
  const fresh = {};
  engine.recordQcm(fresh, keys[0], false);
  const firsts = new Set(Array.from({ length: 50 }, () => engine.buildFlashcardQuestions(exercise, null, fresh)[0].word_key));
  assert.ok(firsts.size > 1);
});

test("schema: one question, every label with its number, its answers and its place", () => {
  const schemas = exercises.filter((e) => e.kind === "schema");
  assert.ok(schemas.length >= 1);
  for (const exercise of schemas) {
    const [question, ...rest] = engine.buildSchemaQuestions(exercise);
    assert.equal(rest.length, 0, exercise.slug);
    assert.equal(question.labels.length, exercise.words.length, exercise.slug);
    const numbers = new Set();
    for (const label of question.labels) {
      assert.ok(label.number && label.answer, `${exercise.slug}: ${JSON.stringify(label)}`);
      assert.equal(label.accepted[0], label.answer);
      assert.ok(label.x >= 0 && label.x <= 1 && label.y >= 0 && label.y <= 1, `${exercise.slug} n°${label.number}`);
      assert.ok(!numbers.has(label.number), `${exercise.slug}: n°${label.number} en double`);
      numbers.add(label.number);
    }
  }
  const seismes = engine.buildSchemaQuestions(bySlug("svt_4e_seismes_schema"))[0];
  assert.deepEqual(seismes.labels.find((l) => l.number === "9").accepted, ["Foyer", "Foyer sismique"]);
});
