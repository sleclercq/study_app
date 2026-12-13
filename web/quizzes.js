/*
 * quizzes.js - The quizzes the children make from photos: rules shared by the
 * site (create.js, app.js) and the Worker (worker/).
 *
 * Pure functions, no DOM, no network: the page and the Worker apply the very same
 * checks. A made quiz is an ordinary exercise of kind "qcm", "flashcard" or
 * "vocab", in the shape of the entries of exercises.json, so that the engine and
 * the screens play it like the others. The checks on an entry are those of
 * tools/build_site.py (check_qcm_question, check_flashcard): keep them in step.
 */

import { wordKey } from "./engine.js";

// School years being revised right now, one per child (the twins in 4e, their
// sister in 1re): the first ones in the menu, and the only ones a quiz can be
// made for. Bump them every September.
export const CURRENT_LEVELS = ["4e", "1re"];

export const MAX_PHOTOS = 8;
export const MAX_ENTRIES = 150;             // in one section
export const MAX_QUIZ_ENTRIES = 800;        // in one quiz, all sections together
export const MAX_TITLE = 60;                // chapter, section
export const MAX_CONTEXT = 500;
const MAX_TEXT = 600;                       // any text of an entry

/** `language`: a vocabulary list makes sense. Same codes as the files of data/. */
export const SUBJECTS = [
  { id: "allemand", name: "Allemand", color: "#8a6a2a", language: { in: "allemand", code: "de" } },
  { id: "anglais", name: "Anglais", color: "#4a6a9c", language: { in: "anglais", code: "" } },
  { id: "espagnol", name: "Espagnol", color: "#b5562b", language: { in: "espagnol", code: "" } },
  { id: "latin", name: "Latin", color: "#4a7c59", language: { in: "latin", code: "" } },
  { id: "francais", name: "Français", color: "#9c4a4a" },
  { id: "histoire", name: "Histoire", color: "#a0522d" },
  { id: "geographie", name: "Géographie", color: "#2a7f6f" },
  { id: "emc", name: "EMC", color: "#7a5a8a" },
  { id: "maths", name: "Maths", color: "#3a5a9a" },
  { id: "svt", name: "SVT", color: "#5a8f3c" },
  { id: "physique", name: "Physique-Chimie", color: "#8a4a7a" },
  { id: "enseignement_scientifique", name: "Enseignement scientifique", color: "#4a8a8a" },
  { id: "ses", name: "SES", color: "#a07a2a" },
  { id: "nsi", name: "NSI", color: "#3a6ea5" },
  { id: "technologie", name: "Technologie", color: "#6a6a6a" },
  { id: "autre", name: "Autre", color: "#7a6a4a" },
];

export const QUIZ_KINDS = [
  { id: "qcm", name: "QCM", detail: "5 réponses par question" },
  { id: "flashcard", name: "Flashcards", detail: "la question, puis la réponse" },
  { id: "vocab", name: "Vocabulaire", detail: "des mots à traduire dans les deux sens" },
];

export const subjectOf = (id) => SUBJECTS.find((subject) => subject.id === id) ?? null;
export const kindOf = (id) => QUIZ_KINDS.find((kind) => kind.id === id) ?? null;

/** The kinds offered for a subject: vocabulary lists only for languages. */
export const kindsFor = (subjectId) =>
  QUIZ_KINDS.filter((kind) => kind.id !== "vocab" || subjectOf(subjectId)?.language);

const tidy = (value) => (typeof value === "string" ? value.trim() : "");
const oneLine = (value) => tidy(value).replace(/\s+/g, " ");

/** A problem the child can read, as opposed to a bug. */
export class QuizError extends Error {}

/**
 * The form, checked and cleaned: {level, subject, kind, chapter, section, context}.
 * `existing`: the quiz a section is added to, which then decides everything but
 * the section. Throws QuizError.
 */
export function checkForm(form, existing = null) {
  const section = oneLine(form?.section);
  const context = tidy(form?.context);
  if (!section) throw new QuizError("Donne un nom à la partie du cours.");
  if (section.length > MAX_TITLE) throw new QuizError(`Le nom de la partie est trop long (${MAX_TITLE} caractères au plus).`);
  if (context.length > MAX_CONTEXT) throw new QuizError(`Les précisions sont trop longues (${MAX_CONTEXT} caractères au plus).`);
  if (existing) {
    const { level, subject, kind, chapter } = existing;
    return { level, subject, kind, chapter, section, context };
  }
  const { level, subject, kind } = form ?? {};
  const chapter = oneLine(form?.chapter);
  if (!CURRENT_LEVELS.includes(level)) throw new QuizError("Choisis la classe.");
  if (!subjectOf(subject)) throw new QuizError("Choisis la matière.");
  if (!kindsFor(subject).some((k) => k.id === kind)) throw new QuizError("Choisis le type de quiz.");
  if (!chapter) throw new QuizError("Donne un nom au chapitre.");
  if (chapter.length > MAX_TITLE) throw new QuizError(`Le nom du chapitre est trop long (${MAX_TITLE} caractères au plus).`);
  return { level, subject, kind, chapter, section, context };
}

/** Other accepted answers: cleaned, without repeats nor the answer itself. */
function synonyms(list, answer) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(oneLine).filter((text) => text && text !== answer && text.length <= MAX_TEXT))].slice(0, 12);
}

/**
 * One entry with only the fields its kind uses, or null when it cannot be
 * played (an empty text, two identical choices...).
 */
export function cleanEntry(kind, raw) {
  if (!raw || typeof raw !== "object") return null;
  const text = kind === "vocab" ? oneLine : tidy;
  const source = text(raw.source);
  const canonical = text(raw.canonical);
  if (!source || !canonical || source.length > MAX_TEXT || canonical.length > MAX_TEXT) return null;
  const entry = { source, canonical };
  if (kind === "qcm") {
    const wrong = Array.isArray(raw.wrong) ? raw.wrong.map(tidy) : [];
    if (wrong.length !== 4 || wrong.some((choice) => !choice || choice.length > MAX_TEXT)) return null;
    if (new Set([canonical, ...wrong].map((choice) => choice.toLowerCase())).size !== 5) return null;
    // Only questions on the lesson: the ones that show code need check_qcm.py.
    entry.type = "cours";
    entry.wrong = wrong;
    const explanation = tidy(raw.explanation);
    if (explanation) entry.explanation = explanation.slice(0, MAX_TEXT);
  }
  if (kind === "vocab") {
    const altSource = synonyms(raw.alt_source, source);
    const altTarget = synonyms(raw.alt_target, canonical);
    if (altSource.length) entry.alt_source = altSource;
    if (altTarget.length) entry.alt_target = altTarget;
  }
  return entry;
}

/** Entries not already in `known` (a Set of word keys, completed on the way). */
export function withoutRepeats(entries, known = new Set()) {
  return entries.filter((entry) => {
    const key = wordKey(entry);
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
}

/**
 * The exercise the site plays. `sections`: [{theme, entries}], oldest first. Two
 * sections of the same name are shown as one, and an entry is only kept once:
 * two with the same key would share their progress.
 */
export function quizExercise({ slug, level, subject, kind, chapter }, sections) {
  const about = subjectOf(subject) ?? subjectOf("autre");
  const type = kindOf(kind);
  const byTheme = new Map();
  for (const { theme, entries } of sections) {
    const key = theme.toLowerCase();
    if (!byTheme.has(key)) byTheme.set(key, { theme, entries: [] });
    byTheme.get(key).entries.push(...entries);
  }
  const words = withoutRepeats([...byTheme.values()].flatMap(({ theme, entries }) =>
    entries.map((entry) => ({ ...entry, theme }))));
  const language = kind === "vocab" ? about.language : null;
  return {
    slug,
    name: `${about.name} - ${chapter} : ${type.name}`,
    level,
    kind,
    sort_order: 200,
    color: about.color,
    button_label: `${about.name} - ${chapter}\n(${type.name} : ${type.detail})`,
    source_language: language ? "Français" : "",
    target_language: language ? about.name : "",
    source_lang_code: language ? "fr" : "",
    target_lang_code: language ? language.code : "",
    canonical_prompt: language ? `Traduis en ${language.in} : « {source} »` : "",
    reverse_prompt: language ? "Traduis en français : « {canonical} »" : "",
    form_prompt: "",
    // What tells a made quiz from a file of data/: the site offers to complete or delete it.
    made: { subject, chapter },
    words,
  };
}

/** The menu: the files of data/, then the made quizzes (a file wins over the same slug). */
export function mergeCatalog(exercises, quizzes) {
  const slugs = new Set(exercises.map((exercise) => exercise.slug));
  return [...exercises, ...quizzes.filter((quiz) => !slugs.has(quiz.slug))];
}
