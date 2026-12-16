#!/usr/bin/env python3
"""
build_site.py - Builds the website: web/ + data/ -> _site/.

    python3 tools/build_site.py            # build into _site/
    python3 tools/build_site.py --serve    # build, then serve on http://localhost:8000

The GitHub workflow (.github/workflows/site.yml) runs this same build on every
push to main and publishes _site/ on GitHub Pages: nothing else to do.

What it does:
  - reads every exercise file under data/ with the rule of the desktop app
    (db._exercise_files): any *.json, folders starting with "_" skipped;
  - checks them, and stops with a readable message rather than publish a
    broken site (the version already online then simply stays);
  - writes _site/exercises.json: every exercise with only the fields the site
    reads (the "_notes", "_carnet"... documentation fields stay in the repo);
  - copies the images of the "schema" exercises (a diagram to label) and of
    the QCM questions that have one (a circuit) into _site/images/, a content
    hash on their URL;
  - copies web/ and stamps a build id on the file names, so that a phone never
    mixes the files of two publications.

Standard library only: nothing to install, here or on the GitHub runner.
"""

import argparse
import functools
import hashlib
import http.server
import json
import mimetypes
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
WEB_DIR = ROOT / "web"
DEFAULT_OUT = ROOT / "_site"

# Left behind in every build, so that --out never wipes a folder it did not create.
MARKER = ".build_site"

# Files of web/ that are not part of the site.
NOT_PUBLISHED = {"package.json"}

# Exercise metadata read by the site, with the defaults of db._EXERCISE_META.
META_DEFAULTS = {
    "level": "",
    "kind": "forms",
    "sort_order": 100,
    "color": "#4a7c59",
    "button_label": "",
    "source_language": "",
    "target_language": "",
    "source_lang_code": "",
    "target_lang_code": "",
    "canonical_prompt": "",
    "reverse_prompt": "",
    "form_prompt": "",
}
# Only for kind "schema" (a diagram to label).
SCHEMA_META = {"schema_prompt": "", "image_alt": ""}
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".svg"}

KINDS = {"forms", "triple", "vocab", "leitner", "sentences", "accord_pp", "qcm", "flashcard", "schema"}
ACCORD_CASES = {"sans_auxiliaire", "avec_etre", "avoir_cod_apres", "avoir_cod_avant"}
TRIPLE_LABELS = {"base verbale", "prétérit", "participe passé"}
QCM_TYPES = {"cours", "resultat", "code"}
# Fields of a QCM question read by the site, besides source / canonical / theme.
# "image" (relative to the JSON file, like a schema's) is published apart.
QCM_FIELDS = ("type", "code", "output", "wrong", "explanation", "image_alt")

# How the site reads an accord sentence (web/engine.js, accordTokens and stripPunct).
TOKEN_STRIP = ".,;:!?\"'»«()"
PUNCT_STRIP = ".,;:!?\"'»«()-"


def exercise_files(data_dir: Path) -> list:
    """Same rule as db._exercise_files: data/**/*.json, "_" folders never read."""
    return sorted(
        path for path in data_dir.rglob("*.json")
        if not any(part.startswith("_") for part in path.relative_to(data_dir).parts)
    )


def check_exercise(exercise, where: str, path: Path = None) -> list:
    """Problems that would break the exercise on the site (empty list = fine)."""
    if not isinstance(exercise, dict):
        return [f"{where} : le fichier doit contenir un objet JSON {{...}}."]
    errors = []
    for key in ("slug", "name"):
        if not isinstance(exercise.get(key), str) or not exercise.get(key).strip():
            errors.append(f'{where} : champ "{key}" manquant ou vide.')
    kind = exercise.get("kind", META_DEFAULTS["kind"])
    if kind not in KINDS:
        errors.append(f'{where} : kind "{kind}" inconnu (attendu : {", ".join(sorted(KINDS))}).')
    words = exercise.get("words")
    if not isinstance(words, list):
        return errors + [f'{where} : "words" doit être une liste.']

    for number, word in enumerate(words, start=1):
        at = f"{where}, mot n°{number}"
        if not isinstance(word, dict):
            errors.append(f"{at} : doit être un objet {{...}}.")
            continue
        for key in ("source", "canonical"):
            if not isinstance(word.get(key), str):
                errors.append(f'{at} : champ "{key}" manquant (texte attendu, "" si vide).')
        forms = word.get("forms", [])
        if not isinstance(forms, list) or any(
            not isinstance(f, dict) or not isinstance(f.get("label"), str) or not isinstance(f.get("value"), str)
            for f in forms
        ):
            errors.append(f'{at} : "forms" doit être une liste de {{"label": ..., "value": ...}}.')
            continue
        for key in ("alt_source", "alt_target"):
            if not isinstance(word.get(key, []), list) or any(not isinstance(v, str) for v in word.get(key, [])):
                errors.append(f'{at} : "{key}" doit être une liste de textes.')
        labels = {f["label"]: f["value"] for f in forms}
        if kind == "accord_pp" and labels.get("__case__") not in ACCORD_CASES:
            errors.append(f'{at} : __case__ "{labels.get("__case__", "")}" inconnu '
                          f'(attendu : {", ".join(sorted(ACCORD_CASES))}).')
        if kind == "triple" and not TRIPLE_LABELS <= set(labels):
            errors.append(f'{at} : il faut les trois formes {", ".join(sorted(TRIPLE_LABELS))}.')
        if kind == "qcm":
            errors.extend(check_qcm_question(word, at))
            if "image" in word:
                errors.extend(check_image(word.get("image"), at, path))
        if kind == "flashcard":
            errors.extend(check_flashcard(word, at))
        if kind == "schema":
            errors.extend(check_schema_label(word, at))
    if kind == "schema":
        errors.extend(check_schema(exercise, words, where, path))
    if kind in ("qcm", "flashcard"):
        keys = [qcm_key(word) for word in words if isinstance(word, dict)]
        for key in sorted({key for key in keys if keys.count(key) > 1}):
            errors.append(f"{where} : la question « {key[0]} » est en double (même code, même réponse) : "
                          "les deux partageraient la même progression.")
    return errors


def qcm_key(word: dict) -> tuple:
    """What tells two questions apart, like engine.wordKey on the site."""
    return tuple(str(word.get(key, "")) for key in ("source", "canonical", "code", "output", "image"))


def check_qcm_question(word: dict, at: str) -> list:
    """Five choices, one of them right, all different: otherwise the QCM lies."""
    errors = [f'{at} : "{key}" doit être un texte.'
              for key in ("source", "canonical", "code", "output", "explanation", "theme")
              if not isinstance(word.get(key, ""), str)]
    if errors:
        return errors
    kind = word.get("type", "cours")
    if kind not in QCM_TYPES:
        errors.append(f'{at} : type "{kind}" inconnu (attendu : {", ".join(sorted(QCM_TYPES))}).')
    if not word.get("source", "").strip():
        errors.append(f'{at} : la question ("source") est vide.')
    wrong = word.get("wrong")
    if not isinstance(wrong, list) or len(wrong) != 4 or any(not isinstance(w, str) or not w.strip() for w in wrong):
        errors.append(f'{at} : "wrong" doit contenir exactement 4 mauvaises réponses (textes non vides).')
    elif not word.get("canonical", "").strip():
        errors.append(f'{at} : "canonical" (la bonne réponse) est vide.')
    elif len({w.strip() for w in wrong} | {word["canonical"].strip()}) != 5:
        errors.append(f'{at} : les 5 propositions ne sont pas toutes différentes '
                      '(ou la bonne réponse est aussi dans "wrong").')
    if kind == "resultat" and not word.get("code", "").strip():
        errors.append(f'{at} : une question "resultat" montre un code : "code" est vide.')
    if kind == "code" and not word.get("output", "").strip():
        errors.append(f'{at} : une question "code" montre le résultat voulu : "output" est vide.')
    return errors


def check_flashcard(word: dict, at: str) -> list:
    """A question and its answer, both written: the child sees nothing else."""
    if not isinstance(word.get("theme", ""), str):
        return [f'{at} : "theme" doit être un texte.']
    return [f'{at} : {what} ("{key}") est vide.'
            for key, what in (("source", "la question"), ("canonical", "la réponse"))
            if isinstance(word.get(key), str) and not word[key].strip()]


def check_schema_label(word: dict, at: str) -> list:
    """A number on the diagram, the label to write, and where the number sits."""
    errors = [f'{at} : {what} ("{key}") est vide.'
              for key, what in (("source", "le numéro"), ("canonical", "la légende"))
              if isinstance(word.get(key), str) and not word[key].strip()]
    for key in ("x", "y"):
        value = word.get(key)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= 1:
            errors.append(f'{at} : "{key}" doit être un nombre entre 0 et 1 '
                          "(la place du numéro, en fraction de la largeur ou de la hauteur de l'image).")
    return errors


def schema_image(exercise: dict, path: Path) -> Path:
    """The image file of a schema exercise or of a QCM question: its "image" is
    relative to the JSON file."""
    return (path.parent / exercise["image"]).resolve()


def check_image(image, where: str, path: Path) -> list:
    """An "image" names a published picture inside data/, relative to the JSON file."""
    if not isinstance(image, str) or not image.strip():
        return [f'{where} : "image" manquant ou vide (chemin relatif au fichier JSON).']
    if path is None:
        return []
    file = (path.parent / image).resolve()
    if not file.is_relative_to(DATA_DIR) or not file.is_file():
        return [f"{where} : image « {image} » introuvable dans data/."]
    if file.suffix.lower() not in IMAGE_SUFFIXES:
        return [f"{where} : image « {image} » : format non publié "
                f"(attendu : {', '.join(sorted(IMAGE_SUFFIXES))})."]
    return []


def check_schema(exercise: dict, words: list, where: str, path: Path) -> list:
    """The image exists inside data/, and every number is written once."""
    errors = []
    image = exercise.get("image")
    if not isinstance(image, str) or not image.strip():
        errors.append(f'{where} : "image" manquant (le schéma, chemin relatif au fichier JSON).')
    else:
        errors.extend(check_image(image, where, path))
    for key in SCHEMA_META:
        if not isinstance(exercise.get(key, ""), str):
            errors.append(f'{where} : "{key}" doit être un texte.')
    numbers = [w.get("source") for w in words if isinstance(w, dict)]
    for number in sorted({n for n in numbers if numbers.count(n) > 1}, key=str):
        errors.append(f"{where} : le numéro « {number} » est en double sur le schéma.")
    return errors


def cod_found(sentence: str, cod: str) -> bool:
    """True when the __cod__ words appear in a row before the blank: the words the
    child must tap (engine.codIndices takes the last such run, case kept)."""
    words = [w for w in (w.strip(PUNCT_STRIP) for w in cod.split()) if w]
    tokens = sentence.split()
    blank = next((i for i, token in enumerate(tokens) if "_____" in token), len(tokens))
    keys = [None if token.startswith("(") else token.strip(TOKEN_STRIP).strip(PUNCT_STRIP)
            for token in tokens[:blank]]
    return bool(words) and any(keys[start:start + len(words)] == words
                               for start in range(blank - len(words) + 1))


def accord_warnings(exercise, where: str) -> list:
    """avoir_cod_avant sentences whose COD the child could never tap right."""
    found = []
    for number, word in enumerate(exercise["words"], start=1):
        labels = {f["label"]: f["value"] for f in word.get("forms", [])}
        cod = labels.get("__cod__", "")
        if labels.get("__case__") == "avoir_cod_avant" and not cod_found(word["source"], cod):
            found.append(f"{where}, mot n°{number} : __cod__ « {cod} » introuvable avant le blanc de "
                         f"« {word['source']} » (mêmes mots que la phrase, casse comprise) : "
                         "le COD ne pourra jamais être validé.")
    return found


def warnings_for(exercise, where: str) -> list:
    """Not blocking, but worth a look: the classic traps of a vocabulary list,
    and the accord sentences whose COD cannot be found."""
    if exercise.get("kind") == "accord_pp":
        return accord_warnings(exercise, where)
    if exercise.get("kind") not in ("vocab", "leitner", "forms", "triple"):
        return []
    found = []
    seen_pairs = set()
    by_source = {}
    for word in exercise["words"]:
        pair = (word["source"], word["canonical"])
        if pair in seen_pairs:
            found.append(f"{where} : « {word['source']} » est en double (même traduction) : "
                         "les deux partagent la même progression.")
        seen_pairs.add(pair)
        by_source.setdefault(word["source"], []).append(word)
    # Several translations are fine when each word accepts all the others
    # (synonyms via alt_target): whichever the child gives is then right.
    ambiguous = [
        source for source, group in by_source.items()
        if any({o["canonical"] for o in group} - {w["canonical"]} - set(w.get("alt_target", []))
               for w in group)
    ]
    if exercise.get("kind") in ("vocab", "leitner") and ambiguous:
        examples = ", ".join(f"« {source} »" for source in ambiguous[:4])
        found.append(f"{where} : {len(ambiguous)} mot(s) français ont plusieurs traductions ({examples}...) : "
                     "dans le sens français -> langue étrangère, impossible de deviner laquelle est attendue. "
                     "Préciser entre parenthèses, ou accepter l'autre via alt_target.")
    return found


def slim_word(word: dict) -> dict:
    """Only what the site reads: the "_..." documentation fields stay in the repo."""
    out = {"source": word["source"], "canonical": word["canonical"]}
    if word.get("theme"):
        out["theme"] = word["theme"]
    forms = [{"label": f["label"], "value": f["value"]} for f in word.get("forms", [])]
    if forms:
        out["forms"] = forms
    for key in ("alt_source", "alt_target"):
        if word.get(key):
            out[key] = list(word[key])
    for key in QCM_FIELDS:
        if word.get(key):
            out[key] = word[key]
    for key in ("x", "y"):
        if key in word:
            out[key] = word[key]
    return out


def publish_image(file: Path, data_dir: Path, images: dict) -> str:
    """Files `file` for _site/images/ and returns its URL. The hash changes the
    URL when the image changes: never an old copy."""
    published = "images/" + file.relative_to(data_dir.resolve()).as_posix()
    images[published] = file
    return f"{published}?v={hashlib.sha256(file.read_bytes()).hexdigest()[:10]}"


def load_exercises(data_dir: Path):
    """(exercises for the site, errors, warnings, images to publish).

    images: {published path under _site/: source file}."""
    exercises, errors, warnings, images = [], [], [], {}
    slugs = {}
    for path in exercise_files(data_dir):
        where = str(path.relative_to(data_dir.parent))
        try:
            exercise = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as error:
            errors.append(f"{where} : JSON invalide, ligne {error.lineno} colonne {error.colno} ({error.msg}).")
            continue
        problems = check_exercise(exercise, where, path)
        if problems:
            errors.extend(problems)
            continue
        slug = exercise["slug"]
        if slug in slugs:
            errors.append(f'{where} : le slug "{slug}" est déjà celui de {slugs[slug]}.')
            continue
        slugs[slug] = where
        warnings.extend(warnings_for(exercise, where))

        site_exercise = {"slug": slug, "name": exercise["name"]}
        for key, default in META_DEFAULTS.items():
            value = exercise.get(key)
            site_exercise[key] = default if value is None else value
        site_exercise["button_label"] = site_exercise["button_label"] or exercise["name"]
        if site_exercise["kind"] == "schema":
            for key, default in SCHEMA_META.items():
                site_exercise[key] = exercise.get(key) or default
            site_exercise["image"] = publish_image(schema_image(exercise, path), data_dir, images)
        site_exercise["words"] = [slim_word(word) for word in exercise["words"]]
        if site_exercise["kind"] == "qcm":
            for word, site_word in zip(exercise["words"], site_exercise["words"]):
                if word.get("image"):
                    site_word["image"] = publish_image(schema_image(word, path), data_dir, images)
        exercises.append(site_exercise)
    return exercises, errors, warnings, images


def stamp(text: str, suffix: str, build: str) -> str:
    """Put the build id on the local file names a page or a module refers to."""
    text = text.replace("__BUILD__", build)
    if suffix == ".js":
        return re.sub(r'(\bfrom\s+["\'])(\./[^"\'?]+\.js)(["\'])', rf"\g<1>\g<2>?v={build}\g<3>", text)
    if suffix == ".html":
        return re.sub(r'(\b(?:src|href)=")([^":?#]+\.(?:js|css))(")', rf"\g<1>\g<2>?v={build}\g<3>", text)
    return text


def build(out: Path) -> str:
    exercises, errors, warnings, images = load_exercises(DATA_DIR)
    for warning in warnings:
        print(f"attention : {warning}")
    if errors:
        print("\nLe site n'est PAS construit (la version en ligne ne change pas) :", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        sys.exit(1)

    catalog = json.dumps({"exercises": exercises}, ensure_ascii=False, separators=(",", ":"))
    web_files = sorted(
        path for path in WEB_DIR.rglob("*")
        if path.is_file() and path.name not in NOT_PUBLISHED and not path.name.startswith(".")
    )
    digest = hashlib.sha256(catalog.encode("utf-8"))
    for path in web_files:
        digest.update(str(path.relative_to(WEB_DIR)).encode("utf-8"))
        digest.update(path.read_bytes())
    build_id = digest.hexdigest()[:10]

    if out.exists():
        if not (out / MARKER).exists():
            sys.exit(f"{out} existe et n'a pas été créé par ce script : je ne l'efface pas.")
        shutil.rmtree(out)
    out.mkdir(parents=True)
    (out / MARKER).write_text("Dossier généré par tools/build_site.py, effacé à chaque build.\n", encoding="utf-8")

    for path in web_files:
        target = out / path.relative_to(WEB_DIR)
        target.parent.mkdir(parents=True, exist_ok=True)
        if path.suffix in (".html", ".js", ".css"):
            target.write_text(stamp(path.read_text(encoding="utf-8"), path.suffix, build_id), encoding="utf-8")
        else:
            shutil.copyfile(path, target)
    for published, file in images.items():
        target = out / published
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(file, target)
    (out / "exercises.json").write_text(
        json.dumps({"build": build_id, "exercises": exercises}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    words = sum(len(e["words"]) for e in exercises)
    print(f"Site construit dans {out} : {len(exercises)} exercices, {words} mots ou phrases, build {build_id}.")
    return build_id


def serve(out: Path, port: int) -> None:
    mimetypes.add_type("application/manifest+json", ".webmanifest")
    mimetypes.add_type("text/javascript", ".js")
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(out))
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        print(f"Aperçu sur http://localhost:{port}/  (Ctrl+C pour arrêter)")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def main() -> None:
    parser = argparse.ArgumentParser(description="Construit le site de révisions dans _site/.")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="dossier de sortie (défaut : _site/)")
    parser.add_argument("--serve", action="store_true", help="puis le servir en local pour l'essayer")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    out = args.out.resolve()
    build(out)
    if args.serve:
        serve(out, args.port)


if __name__ == "__main__":
    main()
