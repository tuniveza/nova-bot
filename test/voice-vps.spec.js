// NovaBot's voice on the VPS (vps/voice/server.py): with VOICE_URL and VOICE_KEY set, /speak and
// /listen use the server's own voice service (a British voice; Whisper), with its key, and say so
// plainly when it's down. (On Cloudflare they use Workers AI, as before.)
import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../src";
import { STAFF_COOKIE } from "./sign-in.js";

const BASE = "https://novacane-worker.test";
const VOICE = { ...env, VOICE_URL: "http://127.0.0.1:8791", VOICE_KEY: "voice-test-key" };
let calls = [];
let up = true;

function fakeVoice() {
  calls = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init = {}) => {
    calls.push({ url: String(url), auth: new Headers(init.headers).get("Authorization"), type: new Headers(init.headers).get("Content-Type") });
    if (!up) throw new Error("connection refused");
    if (String(url).endsWith("/speak")) return new Response(new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4]), { headers: { "Content-Type": "audio/wav" } });
    if (String(url).endsWith("/listen")) return Response.json({ text: " How much is a session? " });
    return new Response("?", { status: 404 });
  });
}
afterEach(() => {
  vi.restoreAllMocks();
  up = true;
});
async function call(path, init, e = VOICE) {
  const ctx = createExecutionContext();
  const res = await worker.fetch(new Request(BASE + path, { method: "POST", headers: { Origin: "https://novacane.co.uk", ...(init.headers || {}) }, body: init.body }), e, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

describe("NovaBot's voice on the VPS", () => {
  it("speaks with the server's own voice, with its key", async () => {
    fakeVoice();
    const res = await call("/speak", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "Hello from Novacane." }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("audio/wav");
    expect(calls).toEqual([{ url: "http://127.0.0.1:8791/speak", auth: "Bearer voice-test-key", type: "application/json" }]);
  });
  it("hears what was said with the server's Whisper", async () => {
    fakeVoice();
    const res = await call("/listen", { headers: { "Content-Type": "audio/wav" }, body: new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0]) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "How much is a session?" });
    expect(calls[0]).toMatchObject({ url: "http://127.0.0.1:8791/listen", auth: "Bearer voice-test-key", type: "audio/wav" });
  });
  it("says so plainly when the voice service is down", async () => {
    up = false;
    fakeVoice();
    expect((await call("/speak", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "Hi" }) })).status).toBe(503);
    expect((await call("/listen", { headers: { "Content-Type": "audio/wav" }, body: new Uint8Array([1, 2, 3]) })).status).toBe(503);
  });
});

// Nova Phone's voice commands and dictation (POST /app/api/voice, signed in) use the same service: on the VPS there's
// no Workers AI, so they failed every time (the user, 30 Oct 2026: "fix the microphone functionality")
describe("Nova Phone's voice on the VPS", () => {
  const appVoice = (body) => call("/app/api/voice", { headers: { "Content-Type": "audio/wav", Origin: BASE, Cookie: STAFF_COOKIE }, body });
  it("writes down what was said with the server's Whisper, with its key", async () => {
    fakeVoice();
    const res = await appVoice(new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0]));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "How much is a session?" });
    expect(calls[0]).toMatchObject({ url: "http://127.0.0.1:8791/listen", auth: "Bearer voice-test-key", type: "audio/wav" });
  });
  it("says so plainly when the voice service is down", async () => {
    up = false;
    fakeVoice();
    const res = await appVoice(new Uint8Array([1, 2, 3]));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/couldn't write down/);
  });
  it("still needs a sign-in", async () => {
    fakeVoice();
    const res = await call("/app/api/voice", { headers: { "Content-Type": "audio/wav", Origin: BASE }, body: new Uint8Array([1, 2, 3]) });
    expect(res.status).toBe(401);
    expect(calls).toEqual([]);
  });
});
