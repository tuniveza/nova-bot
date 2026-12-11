// Computer: Nova Bot on the VPS, served by Miniflare directly (instead of `wrangler dev`).
//
// Why: `wrangler dev` is Cloudflare's development server. Besides Nova Bot it runs a second runtime as a
// development proxy, a file watcher, a rebuilder and a debugger hook, and on the VPS its memory climbed
// all day (both runtimes, 4-6 MB a minute; 20 Oct 2026, measured: even a hello-world worker keeps
// ~20-170 KB per request under `wrangler dev`). Nova Bot then had to be restarted every hour or two.
// This runs the same bundle with the same bindings and the same stored data (the --persist-to folder's
// v3, exactly as wrangler dev lays it out), the way `wrangler dev` sets Miniflare up, minus the dev extras.
//
//   node vps/serve.mjs   (nova.service; settings from the environment:)
//     NOVA_CONFIG    wrangler.vps.jsonc        the Wrangler config (bindings, crons, assets)
//     NOVA_BUNDLE    /srv/nova/bundle/index.js Nova Bot built into one file (vps/deploy.sh makes it)
//     NOVA_STATE     /srv/nova/state           where its data lives (the same folder wrangler dev used)
//     NOVA_HOST      127.0.0.1                 NOVA_PORT 8787
//     NOVA_UPSTREAM  https://<address>         what request.url shows (wrangler dev's --local-upstream)
//
// The every-minute jobs: GET /cdn-cgi/local/scheduled?cron=* * * * * answers "ok" (nova-cron.service); Miniflare
// never runs them by itself (checked 20 Oct 2026), so they don't run twice.
import path from "node:path";
import { Log, LogLevel, Miniflare, convertV4MiniflareOptions } from "miniflare";
import { unstable_getMiniflareWorkerOptions } from "wrangler";

const env = process.env;
const config = path.resolve(env.NOVA_CONFIG || "wrangler.vps.jsonc");
const bundle = path.resolve(env.NOVA_BUNDLE || "/srv/nova/bundle/index.js");
const state = path.resolve(env.NOVA_STATE || "/srv/nova/state");
const host = env.NOVA_HOST || "127.0.0.1";
const port = Number(env.NOVA_PORT || 8787);
const upstream = env.NOVA_UPSTREAM || undefined;

// The bindings, crons, assets and secrets (.dev.vars) from the Wrangler config, as wrangler dev reads them
const { workerOptions } = unstable_getMiniflareWorkerOptions(config);
// (the bundle is one file, so the rules for loading other file types aren't needed, and Miniflare v5 won't take them)
delete workerOptions.modulesRules;
const name = JSON.parse(stripComments(await (await import("node:fs/promises")).readFile(config, "utf8"))).name;

// Nova Bot's console output goes to the journal, as it did under wrangler dev
function handleStructuredLogs({ level, message }) {
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(message);
}

const mf = new Miniflare(
  convertV4MiniflareOptions({
    host,
    port,
    upstream,
    // GET /cdn-cgi/local/scheduled?cron=… runs the every-minute jobs (Caddy keeps /cdn-cgi/* to the VPS itself)
    unsafeTriggerHandlers: true,
    logRequests: false,
    log: new Log(LogLevel.WARN),
    handleStructuredLogs,
    resourcePersistencePath: path.join(state, "v3"),
    workers: [{ ...workerOptions, name, modules: true, scriptPath: bundle, modulesRoot: path.dirname(bundle) }],
  })
);
await mf.ready;
console.log(`Nova Bot is serving on http://${host}:${port} (Miniflare, data in ${state})`);

// A clean stop when systemd asks (restart or shutdown)
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, async () => {
    try {
      await mf.dispose();
    } finally {
      process.exit(0);
    }
  });
}

// JSONC -> JSON (comments and trailing commas), for reading the worker's name
function stripComments(text) {
  let out = "";
  for (let i = 0, inStr = false; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      out += c;
      if (c === "\\") out += text[++i];
      else if (c === '"') inStr = false;
    } else if (c === '"') {
      inStr = true;
      out += c;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2) + 1;
    } else out += c;
  }
  return out.replace(/,(\s*[}\]])/g, "$1");
}
