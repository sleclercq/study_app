/*
 * index.js - The Worker of https://e.lairning.com: /api/*, everything else being
 * the static site (_site/, see wrangler.jsonc).
 *
 *   POST   /api/generate        {form, slug, photos} -> a draft (stores only a count)
 *   GET    /api/quizzes         {quizzes: [exercise, ...]}
 *   POST   /api/quizzes         publish a draft: {draft_id, slug, form, entries}
 *   DELETE /api/quizzes/<slug>  hide a quiz
 *
 * Who may call it: the devices that hold a client certificate, and those at an
 * address of HOME_IPS (a phone that cannot have one), like the rest of the site.
 * The WAF rule of the zone already blocks the others; it is checked again here
 * because a generation costs money, so a mistake in that rule must not open it
 * to everyone. An address has to be allowed in both places.
 */

import Anthropic from "@anthropic-ai/sdk";
import { MAX_PHOTOS, QuizError, checkForm } from "../web/quizzes.js";
import { generate } from "./generate.js";
import * as store from "./store.js";

const DAILY_LIMIT = 10;
const MAX_PHOTO_CHARS = 4_000_000;       // base64: about 3 MB (create.js sends about 1 MB)
const MAX_BODY_BYTES = 24_000_000;
const HEARTBEAT_MS = 10_000;

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const fail = (message, status) => json({ error: message }, status);

/** An IPv4 address as it is; of an IPv6 one, the first 4 groups: the home, whatever the device. */
function network(address) {
  const ip = address.trim().toLowerCase().replace(/\/64$/, "");
  if (!ip.includes(":")) return ip;
  const [start, end] = ip.split("::").map((part) => part.split(":").filter(Boolean));
  const groups = end ? [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end] : start;
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":");
}

/** HOME_IPS: "192.0.2.1, 2001:db8:0:1::/64". Cloudflare sets CF-Connecting-IP, a caller cannot. */
function isHome(request, env) {
  const ip = request.headers.get("CF-Connecting-IP");
  const homes = (env.HOME_IPS ?? "").split(",").filter((home) => home.trim());
  return Boolean(ip) && homes.some((home) => network(home) === network(ip));
}

const isAllowed = (request, env) =>
  env.LOCAL_DEV === "1" || request.cf?.tlsClientAuth?.certVerified === "SUCCESS" || isHome(request, env);

/** The JSON body. Requiring the type also keeps other sites' forms out. */
async function readBody(request) {
  if (!(request.headers.get("Content-Type") ?? "").startsWith("application/json")) throw new QuizError("Requête illisible.");
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY_BYTES) throw new QuizError("Les photos sont trop lourdes.");
  try {
    const body = await request.json();
    if (body && typeof body === "object") return body;
  } catch { /* below */ }
  throw new QuizError("Requête illisible.");
}

function checkPhotos(photos) {
  if (!Array.isArray(photos) || !photos.length) throw new QuizError("Ajoute au moins une photo.");
  if (photos.length > MAX_PHOTOS) throw new QuizError(`${MAX_PHOTOS} photos au plus.`);
  for (const photo of photos) {
    if (typeof photo !== "string" || !photo.startsWith("/9j/")) throw new QuizError("Une photo est illisible.");   // JPEG
    if (photo.length > MAX_PHOTO_CHARS) throw new QuizError("Une photo est trop lourde.");
  }
  return photos;
}

/** What the child reads when the generation fails. Only the kind of failure is logged. */
function explain(error) {
  if (error instanceof QuizError) return error.message;
  console.error("generate:", error?.name, error?.status ?? "", error?.requestID ?? "", String(error?.cause ?? ""));
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return "La clé de Claude n'est pas acceptée. Préviens un parent.";
  }
  if (error instanceof Anthropic.RateLimitError || error?.status === 529) return "Claude est très demandé en ce moment. Réessaie dans quelques minutes.";
  if (error instanceof Anthropic.BadRequestError) return "Claude a refusé la demande (photos illisibles, ou plus de crédit). Préviens un parent si ça continue.";
  return "La création a échoué. Réessaie dans un moment.";
}

/**
 * One JSON object per line: {type: "wait"} every few seconds, so that nothing on
 * the way cuts a request that lasts minutes, then {type: "done", draft} or
 * {type: "error", message}.
 */
function generationStream(env, form, photos) {
  const abort = new AbortController();
  const encoder = new TextEncoder();
  let heartbeat;
  return new ReadableStream({
    start(controller) {
      const send = (line) => {
        if (!abort.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      };
      send({ type: "wait" });
      heartbeat = setInterval(() => send({ type: "wait" }), HEARTBEAT_MS);
      (async () => {
        try {
          const draft = await generate(env, form, photos, abort.signal);
          send({ type: "done", draft: { id: crypto.randomUUID(), ...draft } });
        } catch (error) {
          if (abort.signal.aborted) return;
          // Refused by the API before anything was written: not billed, not counted.
          if (error instanceof Anthropic.APIError && error.status) await store.returnGeneration(env.DB).catch(() => {});
          send({ type: "error", message: explain(error) });
        } finally {
          clearInterval(heartbeat);
          if (!abort.signal.aborted) controller.close();
        }
      })();
    },
    cancel() {                              // the phone left: stop paying for it
      clearInterval(heartbeat);
      abort.abort();
    },
  });
}

async function postGenerate(request, env) {
  if (!env.ANTHROPIC_API_KEY) return fail("La création de quiz n'est pas encore configurée. Préviens un parent.", 503);
  const body = await readBody(request);
  const photos = checkPhotos(body.photos);
  const form = checkForm(body.form, body.slug ? await store.findQuiz(env.DB, body.slug) : null);
  if (!await store.takeGeneration(env.DB, DAILY_LIMIT)) {
    return fail(`Déjà ${DAILY_LIMIT} quiz créés aujourd'hui : c'est le maximum. Reviens demain !`, 429);
  }
  return new Response(generationStream(env, form, photos), {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function api(request, env, path) {
  const route = `${request.method} ${path}`;
  if (route === "POST /api/generate") return postGenerate(request, env);
  if (route === "GET /api/quizzes") return json({ quizzes: await store.listQuizzes(env.DB) });
  if (route === "POST /api/quizzes") return json(await store.publish(env.DB, await readBody(request)));
  const slug = path.match(/^\/api\/quizzes\/([\w-]+)$/)?.[1];
  if (request.method === "DELETE" && slug) {
    await store.deleteQuiz(env.DB, slug);
    return json({ deleted: slug });
  }
  return fail("Adresse inconnue.", 404);
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (!isAllowed(request, env)) return fail("Accès refusé.", 403);
    try {
      return await api(request, env, pathname);
    } catch (error) {
      if (error instanceof QuizError) return fail(error.message, 400);
      console.error("api:", request.method, pathname, error?.name, error?.message);
      return fail("Quelque chose n'a pas marché. Réessaie dans un moment.", 500);
    }
  },
};
