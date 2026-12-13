#!/usr/bin/env node
/*
 * fake_claude.mjs - Stands in for the Claude API, to try the creation of quizzes
 * without a key and without paying. Answers any photo with a small made-up quiz.
 *
 *   node tools/fake_claude.mjs            # http://localhost:8788, see README.md
 *
 * Also used by tests/worker.test.mjs, which chooses the answers.
 */

import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const qcm = (source, canonical, wrong, doubt = "") => ({
  source, canonical, wrong: Object.fromEntries(wrong.map((text, i) => ["abcd"[i], text])),
  explanation: `Réponse du cours : ${canonical}.`, doubt,
});

const SAMPLES = {
  wrong: {
    entries: [
      qcm("Quelle est la capitale du pays imaginaire ?", "Alpha", ["Bêta", "Gamma", "Delta", "Epsilon"]),
      qcm("En quelle année le pont a-t-il été construit ?", "1752", ["1652", "1792", "1802", "1725"],
        "Le dernier chiffre de la date est mal lisible : 1752 ou 1759 ?"),
      qcm("Que transporte le bateau ?", "Du café", ["Du sucre", "Du bois", "Du sel", "Du fer"]),
    ],
    unreadable: ["Le bas de la première photo, sous le titre « Bilan », est flou."],
  },
  alt_target: {
    entries: [
      { source: "la pomme", canonical: "der Apfel", alt_source: [], alt_target: [], doubt: "Le cours ne donne pas l'article : vérifie « der »." },
      { source: "jouer", canonical: "spielen", alt_source: [], alt_target: [], doubt: "" },
    ],
    unreadable: [],
  },
  card: {
    entries: [
      { source: "Qu'est-ce qu'un comptoir ?", canonical: "Un port de commerce installé à l'étranger.", doubt: "" },
      { source: "Qui contrôle les échanges ?", canonical: "Les compagnies de commerce.", doubt: "" },
    ],
    unreadable: [],
  },
};

/** The sample for the kind of quiz asked, told from the fields of its schema. */
export function sampleFor(request) {
  const fields = request.output_config.format.schema.properties.entries.items.properties;
  return fields.wrong ? SAMPLES.wrong : fields.alt_target ? SAMPLES.alt_target : SAMPLES.card;
}

function streamed(output, stopReason) {
  const event = (data) => `event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`;
  return [
    { type: "message_start", message: { id: "msg_fake", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: typeof output === "string" ? output : JSON.stringify(output) } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 1 } },
    { type: "message_stop" },
  ].map(event).join("");
}

/**
 * Start the server. `answer(request)` returns {output, stop_reason, status, delay},
 * all optional. Resolves to {url, requests, close}.
 */
export function startFakeClaude({ port = 0, answer = () => ({}) } = {}) {
  const requests = [];
  const server = createServer(async (req, res) => {
    if (req.method !== "POST") {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    const request = JSON.parse(body || "{}");
    requests.push(request);
    const { output = null, stop_reason = "end_turn", status = 200, delay = 0 } = answer(request);
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (status !== 200) {
      res.writeHead(status, { "Content-Type": "application/json", "x-should-retry": "false" });
      res.end(JSON.stringify({ type: "error", error: { type: "api_error", message: "fake" } }));
      return;
    }
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(streamed(output ?? sampleFor(request), stop_reason));
  });
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve({
      url: `http://127.0.0.1:${server.address().port}`, requests, close: () => server.close(),
    }));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await startFakeClaude({ port: 8788, answer: () => ({ delay: 3000 }) });
  console.log(`Faux Claude sur ${url} (Ctrl+C pour arrêter)`);
}
