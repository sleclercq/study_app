/*
 * store.js - The made quizzes in the D1 database (migrations/).
 */

import {
  MAX_ENTRIES, MAX_QUIZ_ENTRIES, QuizError, checkForm, cleanEntry, quizExercise, withoutRepeats,
} from "../web/quizzes.js";
import { wordKey } from "../web/engine.js";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Every quiz not deleted, as exercises of the site. */
export async function listQuizzes(db) {
  const [quizzes, sections] = await db.batch([
    db.prepare("SELECT * FROM quizzes WHERE deleted_at IS NULL ORDER BY created_at, slug"),
    db.prepare("SELECT s.slug, s.theme, s.entries FROM sections s JOIN quizzes q ON q.slug = s.slug "
      + "WHERE q.deleted_at IS NULL ORDER BY s.created_at, s.id"),
  ]);
  const bySlug = Map.groupBy(sections.results, (section) => section.slug);
  return quizzes.results.map((quiz) => quizExercise(quiz, (bySlug.get(quiz.slug) ?? [])
    .map(({ theme, entries }) => ({ theme, entries: JSON.parse(entries) }))));
}

/** The row of a quiz that can still receive a part, or a QuizError. */
export async function findQuiz(db, slug) {
  const quiz = await db.prepare("SELECT * FROM quizzes WHERE slug = ? AND deleted_at IS NULL").bind(String(slug)).first();
  if (!quiz) throw new QuizError("Ce quiz n'existe plus.");
  return quiz;
}

/**
 * Publish a draft: {draft_id, slug (the quiz to complete, or null), form,
 * entries}. Sending the same draft again (network lost before the answer)
 * changes nothing. Returns {slug, added}.
 */
export async function publish(db, { draft_id: id, slug = null, form, entries }, now = new Date()) {
  if (!UUID.test(id ?? "")) throw new QuizError("Brouillon illisible. Recommence la création.");
  const already = await db.prepare("SELECT slug FROM sections WHERE id = ?").bind(id).first();
  if (already) return { slug: already.slug, added: 0 };

  const existing = slug ? await findQuiz(db, slug) : null;
  const { level, subject, kind, chapter, section } = checkForm(form, existing);
  if (!Array.isArray(entries) || !entries.length) throw new QuizError("Il n'y a aucune question à publier.");
  if (entries.length > MAX_ENTRIES) throw new QuizError(`Trop de questions d'un coup (${MAX_ENTRIES} au plus).`);
  const cleaned = entries.map((entry) => cleanEntry(kind, entry));
  const bad = cleaned.findIndex((entry) => !entry);
  if (bad >= 0) {
    const shown = String(entries[bad]?.source ?? "").slice(0, 60);
    throw new QuizError(`Une question est incomplète, ou a deux réponses identiques : « ${shown} ».`);
  }

  const known = new Set();
  if (existing) {
    const { results } = await db.prepare("SELECT entries FROM sections WHERE slug = ?").bind(existing.slug).all();
    for (const row of results) for (const entry of JSON.parse(row.entries)) known.add(wordKey(entry));
  }
  const fresh = withoutRepeats(cleaned, known);
  if (!fresh.length) throw new QuizError("Toutes ces questions sont déjà dans le quiz.");
  if (known.size > MAX_QUIZ_ENTRIES) throw new QuizError("Ce quiz est plein : crées-en un nouveau.");

  const target = existing?.slug ?? `quiz_${id}`;
  const stamp = now.toISOString();
  const insertSection = db.prepare("INSERT OR IGNORE INTO sections (id, slug, theme, entries, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, target, section, JSON.stringify(fresh), stamp);
  await db.batch(existing ? [insertSection] : [
    db.prepare("INSERT OR IGNORE INTO quizzes (slug, level, subject, kind, chapter, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(target, level, subject, kind, chapter, stamp),
    insertSection,
  ]);
  return { slug: target, added: fresh.length };
}

/** Hide a quiz. Nothing is erased: deleted_at back to NULL restores it. */
export async function deleteQuiz(db, slug, now = new Date()) {
  await db.prepare("UPDATE quizzes SET deleted_at = ? WHERE slug = ? AND deleted_at IS NULL")
    .bind(now.toISOString(), slug).run();
}

const dayOf = (now) => now.toISOString().slice(0, 10);

/** Count one generation; false when the day's limit is reached (one statement: no race). */
export async function takeGeneration(db, limit, now = new Date()) {
  const row = await db.prepare("INSERT INTO usage (day, count) VALUES (?1, 1) "
    + "ON CONFLICT (day) DO UPDATE SET count = count + 1 WHERE count < ?2 RETURNING count").bind(dayOf(now), limit).first();
  return Boolean(row);
}

/** Give one back: the request failed before Claude wrote anything. */
export async function returnGeneration(db, now = new Date()) {
  await db.prepare("UPDATE usage SET count = count - 1 WHERE day = ? AND count > 0").bind(dayOf(now)).run();
}
