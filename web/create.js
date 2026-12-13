/*
 * create.js - The screens where a child makes a quiz from photos of the lesson:
 *
 *   form (photos, class, subject...) -> waiting -> review -> published
 *
 * The photos are reduced here, sent once to the Worker (worker/index.js) and
 * never kept: not on the device, not on the server. The child reviews only the
 * entries Claude has a doubt about.
 */

import {
  CURRENT_LEVELS, MAX_CONTEXT, MAX_PHOTOS, MAX_TITLE, QUIZ_KINDS, SUBJECTS, QuizError,
  checkForm, cleanEntry, kindsFor,
} from "./quizzes.js";
import { h, show, toast, topBar } from "./ui.js";

// The most Claude sees of an image: larger is only slower, smaller costs handwriting.
const PHOTO_SIDE = 2576;
const PHOTO_QUALITY = 0.85;

const OFFLINE = "Pas de connexion. Vérifie internet, puis réessaie.";

/** The JSON of an API call; throws QuizError with the message to show. */
async function api(method, path, body, signal) {
  let response;
  try {
    response = await fetch(path, {
      method, signal, body: body && JSON.stringify(body),
      headers: body ? { "Content-Type": "application/json" } : {},
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new QuizError(OFFLINE);
  }
  if (response.ok) return response;
  const { error } = await response.json().catch(() => ({}));
  throw new QuizError(error ?? "Le serveur ne répond pas. Réessaie dans un moment.");
}

/** The made quizzes, or null where there is no API (GitHub Pages, local preview). */
export async function fetchQuizzes() {
  try {
    const response = await fetch("api/quizzes", { cache: "no-cache" });
    const { quizzes } = await response.json();
    return response.ok && Array.isArray(quizzes) ? quizzes : null;
  } catch {
    return null;
  }
}

export const deleteQuiz = (slug) => api("DELETE", `api/quizzes/${slug}`);

/** A photo turned upright and reduced, as a JPEG. Redrawing it also drops its date and place. */
async function reducePhoto(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = h("canvas", { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", PHOTO_QUALITY));
  if (!blob) throw new Error("photo");
  return blob;
}

const base64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(",")[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/**
 * Open the form. `quizzes`: the made quizzes, which can receive a new part.
 * `level`: the class shown first. `onBack()` leaves; `onPublished(slug)` is
 * called once the quiz is online.
 */
export function showCreate({ quizzes, level, onBack, onPublished }) {
  const photos = [];             // {blob, url}
  let loading = 0;

  // ---- Form --------------------------------------------------------------

  const option = (value, label) => h("option", { value }, label);
  const choice = (label, options, onchange) => {
    const select = h("select", { class: "text-field", onchange }, options);
    return { select, row: h("label", { class: "field" }, h("span", { class: "field-label" }, label), select) };
  };
  const textField = (label, placeholder, props = {}) => {
    const input = h("input", { type: "text", class: "text-field", placeholder, maxlength: MAX_TITLE, autocomplete: "off", ...props });
    return { input, row: h("label", { class: "field" }, h("span", { class: "field-label" }, label), input) };
  };

  const levels = choice("Classe", CURRENT_LEVELS.map((id) => option(id, id)), refresh);
  if (CURRENT_LEVELS.includes(level)) levels.select.value = level;
  const subjects = choice("Matière", [option("", "Choisis…"), SUBJECTS.map(({ id, name }) => option(id, name))], refresh);
  const kinds = choice("Type de quiz", [], refresh);
  const targets = choice("Où le ranger", [], refresh);
  const chapter = textField("Chapitre", "Ex. : L'Europe au XVIIIe siècle");
  const section = textField("Partie du cours", "Ex. : II. B. Les échanges", { list: "known-sections" });
  const sections = h("datalist", { id: "known-sections" });
  const context = h("textarea", {
    class: "text-field", rows: "3", maxlength: MAX_CONTEXT,
    placeholder: "Ex. : le contrôle porte seulement sur la partie B",
  });

  const thumbs = h("div", { class: "photo-grid" });
  const photoCount = h("p", { class: "hint-text" });
  const picker = (label, props) => h("label", { class: "btn secondary" }, label,
    h("input", { type: "file", accept: "image/*", class: "visually-hidden", onchange: addPhotos, ...props }));
  const create = h("button", { class: "btn primary big", type: "submit" }, "Créer le quiz");

  const form = h("form", { class: "create-form", onsubmit: submit },
    h("h2", { class: "section-title" }, "1. Les photos du cours"),
    h("div", { class: "button-row" },
      picker("Prendre une photo", { capture: "environment" }),
      picker("Choisir des photos", { multiple: true })),
    thumbs,
    photoCount,
    h("h2", { class: "section-title" }, "2. De quoi ça parle"),
    levels.row, subjects.row, kinds.row, targets.row, chapter.row, section.row, sections,
    h("label", { class: "field" }, h("span", { class: "field-label" }, "Précisions (si tu veux)"), context),
    create,
    h("p", { class: "hint-text" }, "Les photos servent à écrire les questions (par Claude, une IA), puis elles sont oubliées : l'appli ne les garde pas. Évite d'y montrer des noms."));

  const target = () => quizzes.find((quiz) => quiz.slug === targets.select.value) ?? null;

  /** Keep the choices that depend on one another in step. */
  function refresh() {
    const fill = (select, options) => {
      const before = select.value;
      select.replaceChildren(...options);
      if (options.some((o) => o.value === before)) select.value = before;
    };
    const subject = subjects.select.value;
    fill(kinds.select, (subject ? kindsFor(subject) : QUIZ_KINDS.slice(0, 2))
      .map(({ id, name, detail }) => option(id, `${name} (${detail})`)));
    const same = quizzes.filter((quiz) => quiz.level === levels.select.value
      && quiz.made.subject === subject && quiz.kind === kinds.select.value);
    fill(targets.select, [option("", "Un nouveau quiz"), ...same.map((quiz) => option(quiz.slug, `Ajouter à « ${quiz.made.chapter} »`))]);
    targets.row.hidden = !same.length;
    chapter.row.hidden = Boolean(target());
    const themes = new Set((target()?.words ?? []).map((word) => word.theme));
    sections.replaceChildren(...[...themes].map((theme) => option(theme)));
  }

  function refreshPhotos() {
    thumbs.replaceChildren(...photos.map((photo, i) => h("div", { class: "photo" },
      h("img", { src: photo.url, alt: `Photo ${i + 1}` }),
      h("button", {
        class: "photo-remove", type: "button", "aria-label": `Enlever la photo ${i + 1}`,
        onclick: () => {
          URL.revokeObjectURL(photo.url);
          photos.splice(photos.indexOf(photo), 1);
          refreshPhotos();
        },
      }, "✕"))));
    photoCount.textContent = loading ? "Préparation des photos…"
      : photos.length ? `${photos.length} photo${photos.length > 1 ? "s" : ""} sur ${MAX_PHOTOS} au plus`
        : `Bien nettes, à plat, une page par photo. ${MAX_PHOTOS} au plus.`;
    create.disabled = loading > 0;
  }

  async function addPhotos(event) {
    const files = [...event.target.files];
    event.target.value = "";
    loading++;
    refreshPhotos();
    for (const file of files) {
      if (photos.length >= MAX_PHOTOS) {
        toast(`${MAX_PHOTOS} photos au plus : les autres n'ont pas été ajoutées.`);
        break;
      }
      try {
        const blob = await reducePhoto(file);
        photos.push({ blob, url: URL.createObjectURL(blob) });
      } catch {
        toast("Cette photo ne s'ouvre pas sur cet appareil. Essaie avec une autre (JPEG ou PNG).");
      }
    }
    loading--;
    refreshPhotos();
  }

  function leave() {
    if (photos.length && !window.confirm("Abandonner ce quiz ?")) return;
    close();
    onBack();
  }

  function close() {
    for (const { url } of photos) URL.revokeObjectURL(url);
    photos.length = 0;
  }

  function showForm() {
    show(h("div", { class: "screen" }, topBar({ title: "Nouveau quiz", back: leave }), form), { back: leave });
  }

  async function submit(event) {
    event.preventDefault();
    let checked;
    try {
      if (!photos.length) throw new QuizError("Ajoute au moins une photo.");
      checked = checkForm({
        level: levels.select.value, subject: subjects.select.value, kind: kinds.select.value,
        chapter: chapter.input.value, section: section.input.value, context: context.value,
      }, target() && { ...target(), ...target().made });
    } catch (error) {
      toast(error.message);
      return;
    }
    await generate(checked, target()?.slug ?? null);
  }

  // ---- Waiting -----------------------------------------------------------

  async function generate(checked, slug) {
    const abort = new AbortController();
    const cancel = () => {
      if (!window.confirm("Arrêter la création de ce quiz ?")) return;
      abort.abort();
      showForm();
    };
    const started = Date.now();
    const elapsed = h("p", { class: "muted center" });
    const tick = () => {
      const seconds = Math.round((Date.now() - started) / 1000);
      elapsed.textContent = seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, "0")} s`;
    };
    tick();
    const timer = setInterval(tick, 1000);
    show(h("div", { class: "screen" },
      topBar({ title: "Nouveau quiz", back: cancel }),
      h("div", { class: "waiting", role: "status" },
        h("div", { class: "spinner", "aria-hidden": "true" }),
        h("p", { class: "lead center" }, "Lecture de ton cours et écriture des questions…"),
        h("p", { class: "center" }, "Ça peut prendre quelques minutes. Laisse l'appli ouverte et l'écran allumé.")),
      elapsed),
    { back: cancel, onLeave: () => clearInterval(timer) });
    // Once the phone sleeps, the answer would be lost.
    const awake = await navigator.wakeLock?.request("screen").catch(() => null);

    try {
      const images = await Promise.all(photos.map(({ blob }) => base64(blob)));
      const response = await api("POST", "api/generate", { form: checked, slug, photos: images }, abort.signal);
      let last = null;
      try {
        last = JSON.parse((await response.text()).trim().split("\n").at(-1));   // the lines before are "wait"
      } catch { /* cut on the way */ }
      if (abort.signal.aborted) return;
      if (last?.type === "error") throw new QuizError(last.message);
      if (last?.type !== "done") throw new QuizError("La connexion a été coupée avant la fin. Réessaie.");
      review(checked, slug, last.draft);
    } catch (error) {
      if (abort.signal.aborted) return;
      showForm();                          // photos and choices are still there
      toast(error instanceof QuizError ? error.message : "La création a échoué. Réessaie.");
    } finally {
      awake?.release().catch(() => {});
    }
  }

  // ---- Review: only what Claude has a doubt about --------------------------

  function review(checked, slug, draft) {
    const entries = [...draft.entries];         // null = removed
    const pending = new Set(draft.doubts.map(({ index }) => index));
    const unit = (n) => `${n} ${checked.kind === "vocab" ? "mot" : checked.kind === "flashcard" ? "carte" : "question"}${n > 1 ? "s" : ""}`;

    const summary = h("p", { class: "muted center" });
    const publishButton = h("button", { class: "btn primary big", type: "button", onclick: publish }, "Publier le quiz");
    const back = () => {
      if (window.confirm("Abandonner ces questions ? Elles ne sont pas encore publiées.")) showForm();
    };

    function update() {
      const kept = entries.filter(Boolean).length;
      summary.textContent = pending.size ? `Encore ${pending.size} à vérifier avant de publier.` : `${unit(kept)} à publier.`;
      publishButton.disabled = pending.size > 0 || !kept;
    }

    function doubtCard({ index, reason }) {
      const entry = entries[index];
      const field = (label, value) => {
        const input = h("textarea", { class: "text-field", rows: Math.min(6, Math.ceil(value.length / 28)) }, value);
        return { input, row: h("label", { class: "field" }, h("span", { class: "field-label" }, label), input) };
      };
      const vocab = checked.kind === "vocab";
      const source = field(vocab ? "Français" : "Question", entry.source);
      const canonical = field(vocab ? "Traduction" : "Bonne réponse", entry.canonical);
      const wrong = (entry.wrong ?? []).map((text, i) => field(`Mauvaise réponse ${i + 1}`, text));
      const explanation = entry.explanation ? field("Explication", entry.explanation) : null;

      const done = (label) => {
        pending.delete(index);
        card.replaceChildren(h("p", { class: "doubt-done" }, label));
        update();
      };
      const keep = () => {
        const edited = {
          ...entry, source: source.input.value, canonical: canonical.input.value,
          wrong: wrong.map(({ input }) => input.value), explanation: explanation?.input.value,
        };
        // The synonyms went with the old answer.
        if (edited.source !== entry.source) edited.alt_source = [];
        if (edited.canonical !== entry.canonical) edited.alt_target = [];
        const clean = cleanEntry(checked.kind, edited);
        if (!clean) {
          toast("Il manque un texte, ou deux réponses sont identiques.");
          return;
        }
        entries[index] = clean;
        done(`✓  ${clean.source}`);
      };
      const remove = () => {
        entries[index] = null;
        done(`Enlevé : ${entry.source}`);
      };
      const card = h("section", { class: "doubt" },
        h("p", { class: "doubt-reason" }, reason),
        [source, canonical, explanation].filter(Boolean).map(({ row }) => row),
        wrong.length ? h("details", {}, h("summary", {}, "Voir les mauvaises réponses"), wrong.map(({ row }) => row)) : null,
        h("div", { class: "button-row" },
          h("button", { class: "btn secondary", type: "button", onclick: remove }, "Enlever"),
          h("button", { class: "btn primary", type: "button", onclick: keep }, "C'est bon")));
      return card;
    }

    async function publish() {
      publishButton.disabled = true;
      publishButton.textContent = "Publication…";
      try {
        const response = await api("POST", "api/quizzes", { draft_id: draft.id, slug, form: checked, entries: entries.filter(Boolean) });
        const published = await response.json();
        close();
        onPublished(published.slug);
      } catch (error) {
        publishButton.textContent = "Publier le quiz";
        publishButton.disabled = false;
        toast(error instanceof QuizError ? error.message : OFFLINE);
      }
    }

    update();
    show(h("div", { class: "screen" },
      topBar({ title: "Ton quiz est prêt", back }),
      h("p", { class: "lead center" }, `${unit(draft.entries.length)} sur « ${checked.section} »`),
      draft.unreadable.length ? h("div", { class: "banner" },
        h("p", {}, "Pas lu sur tes photos, donc absent du quiz :"),
        h("ul", {}, draft.unreadable.map((line) => h("li", {}, line)))) : null,
      draft.doubts.length ? [
        h("p", {}, `Prends ton cours et vérifie ${draft.doubts.length > 1 ? `ces ${draft.doubts.length} points` : "ce point"} :`),
        draft.doubts.map(doubtCard),
      ] : h("p", { class: "center" }, "Rien à vérifier."),
      summary,
      publishButton),
    { back });
  }

  refresh();
  refreshPhotos();
  showForm();
}
