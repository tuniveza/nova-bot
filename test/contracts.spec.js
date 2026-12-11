// Contracts and agreements (src/contracts.js): written from a template, changed by Agent's tool calls
// (a fake Claude here), every change a version, sent by email to each signer's own link, signed or
// declined there, signature due past its day, a Google Doc filled with batchUpdate, and Dropbox
// Sign's webhook checked with its HMAC and taken once only. Nothing here reaches a real service.
import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src";
import { connectGoogle } from "./fakes.js";
import { STAFF_COOKIE } from "./sign-in.js";

const BASE = "https://novacane-worker.test";
const EMAIL_ENV = { MAIL_KEY: "re_test_send_123", INVOICE_FROM: "Novacane Studios <studio@novacane.co.uk>", ANTHROPIC_API_KEY: "sk-test" };
const DS_KEY = "ds-test-key";

let emails, claude, googleCalls, dropbox;

beforeEach(async () => {
	await env.DB.batch(["contract_events", "contract_versions", "contract_signatories", "contracts", "settings", "google_links", "clients"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
	emails = [];
	claude = { replies: [], calls: [] };
	googleCalls = [];
	dropbox = [];
	vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init = {}) => {
		const u = new URL(String(url));
		if (u.origin === "http://mail.test" && u.pathname === "/emails") {
			emails.push(JSON.parse(init.body));
			return Response.json({ id: `email-${emails.length}` });
		}
		if (String(url) === "https://api.anthropic.com/v1/messages") {
			claude.calls.push(JSON.parse(init.body));
			const next = claude.replies.shift();
			return next ? Response.json(next) : new Response("overloaded", { status: 529 });
		}
		if (u.hostname === "oauth2.googleapis.com") return Response.json({ access_token: "access", expires_in: 3600 });
		if (u.hostname === "www.googleapis.com" || u.hostname === "docs.googleapis.com") {
			const method = (init.method || "GET").toUpperCase();
			googleCalls.push({ method, path: u.pathname, body: typeof init.body === "string" && init.body.startsWith("{") ? JSON.parse(init.body) : null });
			if (u.pathname === "/drive/v3/files" && method === "POST") return Response.json({ id: "folder-1" });
			if (u.pathname === "/upload/drive/v3/files") return Response.json({ id: "template-doc" });
			if (u.pathname.endsWith("/copy")) return Response.json({ id: "doc-1", webViewLink: "https://docs.google.com/document/d/doc-1/edit" });
			if (u.pathname.includes(":batchUpdate")) return Response.json({ replies: [] });
			return Response.json({ id: "x", trashed: false });
		}
		if (u.hostname === "api.hellosign.com") {
			dropbox.push({ path: u.pathname, body: init.body });
			return Response.json({ signature_request: { signature_request_id: "sr-1", signatures: [{ signature_id: "sig-ada", signer_email_address: "ada@example.com" }, { signature_id: "sig-studio", signer_email_address: "test-admin@novacane.test" }] } });
		}
		if (/push\.apple\.com|fcm\.googleapis\.com/.test(String(url))) return new Response(null, { status: 201 });
		throw new Error("Unexpected fetch in test: " + url);
	});
});
afterEach(() => vi.restoreAllMocks());

async function call(request, extraEnv = EMAIL_ENV) {
	const ctx = createExecutionContext();
	const res = await worker.fetch(request, { ...env, ...extraEnv }, ctx);
	await waitOnExecutionContext(ctx);
	const text = await res.text();
	let data = null;
	try { data = JSON.parse(text); } catch {}
	return { status: res.status, data, text, headers: res.headers };
}
const api = (path, { method = "POST", body, extraEnv } = {}) =>
	call(new Request(`${BASE}/app/api/${path}`, { method: body && method === "GET" ? "POST" : method, headers: { Cookie: STAFF_COOKIE, "Content-Type": "application/json", Origin: BASE }, body: body ? JSON.stringify(body) : undefined }), extraEnv);
const get = (path, extraEnv) => call(new Request(`${BASE}/app/api/${path}`, { headers: { Cookie: STAFF_COOKIE } }), extraEnv);

const FILLED = { party_b_name: "Ada Client", party_b_email: "ada@example.com", party_b_address: "1 Hill Road, London", project: "Ada's EP", location: "Studio A", hours: "8 hours", start_date: "1 December 2026" };
async function write(extra = {}) {
	const r = await api("contracts", { body: { template: "recording", fields: FILLED, pricing: { amountPence: 40000, paymentTerms: "the day of the last session" }, ...extra } });
	expect(r.status).toBe(201);
	return r.data.contract;
}
const tokens = async (id) => (await env.DB.prepare("SELECT email, token, status FROM contract_signatories WHERE contract_id = ? ORDER BY order_no").bind(id).all()).results;
const SIG = "data:image/png;base64," + "iVBORw0KGgo".padEnd(400, "A");
const sign = (token, body = { name: "Ada Client", signature: SIG, agree: true }) => call(new Request(`${BASE}/contract/${token}/sign`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));

describe("writing one", () => {
	it("starts from a template with its fields, pricing, signers and version 1", async () => {
		const c = await write();
		expect(c.number).toMatch(/^NC-\d{4}$/);
		expect(c.status).toBe("draft");
		expect(c.clauses.length).toBeGreaterThan(5);
		expect(c.signatories.map((s) => [s.role, s.email])).toEqual([["client", "ada@example.com"], ["studio", "test-admin@novacane.test"]]);
		const one = await get(`contracts/${c.id}`);
		expect(one.data.versions.map((v) => v.version)).toEqual([1]);
		expect(one.data.html).toContain("Ada&#39;s EP");
		expect(one.data.html).toContain("£400.00");
		expect(one.data.contract.missing).toEqual([]);
		const list = await get("contracts");
		expect(list.data.templates.length).toBe(6);
		expect(list.data.counts.draft).toBe(1);
	});

	it("shows what's missing, and a PATCH makes a new version", async () => {
		const c = await write({ fields: { party_b_name: "Ada" } });
		expect(c.missing.map((m) => m.key)).toContain("party_b_address");
		const r = await api(`contracts/${c.id}`, { method: "PATCH", body: { fields: { party_b_address: "1 Hill Road" }, title: "Ada's sessions" } });
		expect(r.status).toBe(200);
		expect(r.data.contract.version).toBe(2);
		expect(r.data.contract.title).toBe("Ada's sessions");
		expect((await api(`contracts/${c.id}`, { method: "PATCH", body: { fields: { fee: "£1" } } })).status).toBe(400);
	});
});

describe("Agent", () => {
	it("changes the contract with tool calls, as one new version", async () => {
		const c = await write();
		claude.replies.push(
			{ stop_reason: "tool_use", content: [{ type: "text", text: "Changing it." }, { type: "tool_use", id: "t1", name: "change_pricing", input: { payment_terms: "60 days after the invoice date" } }, { type: "tool_use", id: "t2", name: "add_clause", input: { heading: "Liability insurance", body: "The client keeps public liability insurance." } }, { type: "tool_use", id: "t3", name: "update_clause", input: { clause_id: "nope", body: "x" } }] },
			{ stop_reason: "end_turn", content: [{ type: "text", text: "Payment is now due 60 days after the invoice, and I added a liability insurance clause." }] }
		);
		const r = await api(`contracts/${c.id}/agent`, { body: { message: "change the payment terms to 60 days and add a liability clause" } });
		expect(r.status).toBe(200);
		expect(r.data.changes.map((x) => x.tool)).toEqual(["change_pricing", "add_clause"]);
		expect(r.data.contract.pricing.paymentTerms).toBe("60 days after the invoice date");
		const ids = r.data.contract.clauses.map((x) => x.id);
		expect(ids[ids.length - 1]).toBe("whole");
		expect(ids).toContain("liability-insurance");
		expect(r.data.contract.version).toBe(2);
		expect(r.data.reply).toContain("60 days");
		// (the wrong clause id went back to Claude as an error, not into the contract)
		const second = claude.calls[1].messages.at(-1).content;
		expect(second.find((b) => b.tool_use_id === "t3").is_error).toBe(true);
		expect(claude.calls[0].tools.map((t) => t.name)).toContain("add_signatory");
		const restored = await api(`contracts/${c.id}/restore`, { body: { version: 1 } });
		expect(restored.data.contract.pricing.paymentTerms).toBe("the day of the last session");
		expect(restored.data.contract.version).toBe(3);
	});

	it("can't change a sent contract", async () => {
		const c = await write();
		await api(`contracts/${c.id}/send`, { body: {} });
		const r = await api(`contracts/${c.id}/agent`, { body: { message: "make it 30 days" } });
		expect(r.status).toBe(409);
		expect(claude.calls.length).toBe(0);
	});
});

describe("Nova Agent's key: the Agent chat writes contracts into Contracts (drafts only)", () => {
	const KEY = "agent-key-test";
	const agent = (path, body = {}, key = KEY) => call(new Request(`${BASE}/nova-agent/${path}`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }), { ...EMAIL_ENV, AGENT_NOVA_KEY: KEY });

	it("writes a draft with the asker signing for the studio, custom clauses and extra signers, then changes it", async () => {
		const r = await agent("contracts/draft", {
			staffId: "test-admin", template: "recording", title: "Ada's EP sessions", fields: FILLED, pricing: { amountPence: 60000, depositPercent: 25 }, dueDate: "2027-01-10",
			clauses: [{ heading: "The sessions", body: "Three sessions at {{location}} from {{start_date}}." }, { heading: "Fee", body: "{{party_b_name}} pays {{fee}}." }],
			signers: [{ name: "Bo Manager", email: "bo@example.com", role: "other" }],
			status: "completed", token: "x".repeat(43),
		});
		expect(r.status).toBe(201);
		const c = r.data.contract;
		expect(c.status).toBe("draft");
		expect(c.title).toBe("Ada's EP sessions");
		expect(c.clauses.map((k) => k.heading)).toEqual(["The sessions", "Fee"]);
		expect(c.pricing.amountPence).toBe(60000);
		expect(c.signatories.map((s) => [s.role, s.email])).toEqual([["client", "ada@example.com"], ["studio", "test-admin@novacane.test"], ["other", "bo@example.com"]]);
		expect(r.data.text).toContain("Ada Client pays £600.00.");
		expect(r.data.link).toBe(`/contracts/#${c.id}`);
		expect(r.data.pdfUrl).toMatch(new RegExp(`/app/api/contracts/${c.id}/pdf$`));
		// (it's in the staff list, as a draft, with the asker's name on its history)
		const list = await get("contracts");
		expect(list.data.contracts.map((x) => x.id)).toContain(c.id);
		const one = await get(`contracts/${c.id}`);
		expect(one.data.versions[0].by).toBe("Test Admin with Agent");

		const e = await agent(`contracts/${c.id}/edit`, { staffId: "test-admin", pricing: { paymentTerms: "30 days after the invoice date" }, fields: { project: "Ada's album" }, removeSigners: [c.signatories[2].id], note: "Terms to 30 days" });
		expect(e.status).toBe(200);
		expect(e.data.contract.version).toBe(c.version + 1);
		expect(e.data.contract.pricing.paymentTerms).toBe("30 days after the invoice date");
		expect(e.data.contract.fields.project).toBe("Ada's album");
		expect(e.data.contract.signatories.length).toBe(2);

		const read = await agent(`contracts/${c.id}`);
		expect(read.data.contract.number).toBe(c.number);
		expect((await agent("contracts")).data.contracts[0].id).toBe(c.id);
		expect((await agent("contracts/templates")).data.templates.length).toBe(6);
		expect(emails.length).toBe(0);
	});

	it("never sends, and can't change a sent one or be used without the key", async () => {
		const c = await write();
		for (const job of ["send", "remind", "cancel", "signme"]) expect((await agent(`contracts/${c.id}/${job}`, {})).status).toBe(404);
		await api(`contracts/${c.id}/send`, { body: {} });
		const sent = emails.length;
		expect((await agent(`contracts/${c.id}/edit`, { title: "Changed" })).status).toBe(409);
		expect((await agent("contracts", {}, "wrong-key")).status).toBe(401);
		expect((await agent("contracts/draft", { template: "nope" })).status).toBe(400);
		expect(emails.length).toBe(sent);
	});
});

describe("removing one", () => {
	it("removes a draft or a cancelled one for good; a sent one only once cancelled; never a signed one", async () => {
		const d = await write();
		expect((await api(`contracts/${d.id}`, { method: "DELETE" })).status).toBe(200);
		expect((await get(`contracts/${d.id}`)).status).toBe(404);
		const s = await write();
		await api(`contracts/${s.id}/send`, { body: {} });
		expect((await api(`contracts/${s.id}`, { method: "DELETE" })).status).toBe(409);
		expect((await api(`contracts/${s.id}/cancel`, { body: { note: "Removed" } })).status).toBe(200);
		expect((await api(`contracts/${s.id}`, { method: "DELETE" })).status).toBe(200);
		expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM contract_signatories WHERE contract_id = ?").bind(s.id).first()).n).toBe(0);
		const c = await write();
		await env.DB.prepare("UPDATE contracts SET status = 'completed' WHERE id = ?").bind(c.id).run();
		const r = await api(`contracts/${c.id}`, { method: "DELETE" });
		expect(r.status).toBe(409);
		expect(r.data.error).toMatch(/record/);
	});
});

describe("signing with Nova", () => {
	it("emails each signer their own link; everyone signing completes it", async () => {
		const c = await write();
		const sent = await api(`contracts/${c.id}/send`, { body: { message: "Here it is" } });
		expect(sent.status).toBe(200);
		expect(sent.data.contract.status).toBe("sent");
		expect(emails.length).toBe(2);
		const [ada, studio] = await tokens(c.id);
		expect(emails[0].to).toEqual(["ada@example.com"]);
		expect(emails[0].text).toContain(`/contract/${ada.token}`);
		// The page opens (not Nova Agent) and marks it opened
		const page = await call(new Request(`${BASE}/contract/${ada.token}`, { headers: { "Sec-Fetch-Dest": "document" } }));
		expect(page.status).toBe(200);
		expect(page.text).toContain("Sign the agreement");
		expect((await tokens(c.id))[0].status).toBe("viewed");
		// Bad signatures are turned away
		expect((await sign(ada.token, { name: "Ada", signature: "nope", agree: true })).status).toBe(400);
		expect((await sign(ada.token, { name: "Ada", signature: SIG, agree: false })).status).toBe(400);
		const one = await sign(ada.token);
		expect(one.data).toEqual({ ok: true, status: "signed" });
		expect((await sign(ada.token)).status).toBe(409);
		const two = await sign(studio.token, { name: "Test Admin", signature: SIG, agree: "1" });
		expect(two.data.status).toBe("completed");
		const after = await get(`contracts/${c.id}`);
		expect(after.data.contract.status).toBe("completed");
		const row = await env.DB.prepare("SELECT signed_hash, signature FROM contract_signatories WHERE email = 'ada@example.com'").first();
		expect(row.signed_hash).toMatch(/^[0-9a-f]{64}$/);
		expect(row.signature).toBe(SIG);
		// (and a "signed by everyone" email each)
		expect(emails.filter((e) => e.subject.startsWith("Signed by everyone")).length).toBe(2);
	});

	it("Sign it now: the signed-in person gets their own signing page only, once it's sent", async () => {
		const c = await write();
		expect((await api(`contracts/${c.id}/signme`, { body: {} })).status).toBe(409);
		await api(`contracts/${c.id}/send`, { body: {} });
		const [, studio] = await tokens(c.id);
		const r = await api(`contracts/${c.id}/signme`, { body: {} });
		expect(r.status).toBe(200);
		expect(r.data).toEqual({ url: `/contract/${studio.token}` });
		await sign(studio.token, { name: "Test Admin", signature: SIG, agree: true });
		expect((await api(`contracts/${c.id}/signme`, { body: {} })).status).toBe(409);
		// (not a signer: nothing)
		await env.DB.prepare("DELETE FROM contract_signatories WHERE contract_id = ? AND role = 'studio'").bind(c.id).run();
		expect((await api(`contracts/${c.id}/signme`, { body: {} })).status).toBe(404);
	});

	it("the page's own form (no script needed to post) signs and comes back to the page", async () => {
		const c = await write();
		await api(`contracts/${c.id}/send`, { body: {} });
		const [ada] = await tokens(c.id);
		const form = new URLSearchParams({ name: "Ada Client", signature: SIG, agree: "1" });
		const r = await call(new Request(`${BASE}/contract/${ada.token}/sign`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form }));
		expect(r.status).toBe(303);
		expect(r.headers.get("Location")).toContain(`/contract/${ada.token}?done=signed`);
		const page = await call(new Request(`${BASE}${new URL(r.headers.get("Location")).pathname}?done=signed`));
		expect(page.text).toContain("Thank you: you&#39;ve signed");
		expect(page.headers.get("Content-Security-Policy")).toContain("script-src 'nonce-");
		const pdf = await call(new Request(`${BASE}/contract/${ada.token}/pdf`));
		expect(pdf.status).toBe(200);
	});

	it("a decline cancels it; a draft can't be signed", async () => {
		const c = await write();
		const [ada] = await tokens(c.id);
		expect((await sign(ada.token)).status).toBe(409);
		await api(`contracts/${c.id}/send`, { body: {} });
		const r = await call(new Request(`${BASE}/contract/${ada.token}/decline`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note: "Fee too high" }) }));
		expect(r.data.ok).toBe(true);
		const after = await get(`contracts/${c.id}`);
		expect(after.data.contract.status).toBe("cancelled");
		expect(after.data.contract.cancelNote).toContain("Fee too high");
	});

	it("is 'signature due' after its sign-by day; back to draft clears signatures and links", async () => {
		const c = await write({ dueDate: "2020-01-01" });
		await api(`contracts/${c.id}/send`, { body: {} });
		const [ada] = await tokens(c.id);
		await sign(ada.token);
		expect((await get(`contracts/${c.id}`)).data.contract.status).toBe("signature_due");
		const remind = await api(`contracts/${c.id}/remind`, { body: {} });
		expect(remind.status).toBe(200);
		expect(emails.at(-1).subject).toMatch(/^Reminder/);
		expect(emails.at(-1).to).toEqual(["test-admin@novacane.test"]);
		const back = await api(`contracts/${c.id}/draft`, { body: {} });
		expect(back.data.contract.status).toBe("draft");
		const now = await tokens(c.id);
		expect(now.every((s) => s.status === "pending")).toBe(true);
		expect(now[0].token).not.toBe(ada.token);
		expect((await call(new Request(`${BASE}/contract/${ada.token}`))).status).toBe(404);
	});

	it("won't send with fields missing", async () => {
		const c = await write({ fields: { party_b_name: "Ada", party_b_email: "ada@example.com" } });
		const r = await api(`contracts/${c.id}/send`, { body: {} });
		expect(r.status).toBe(400);
		expect(r.data.error).toContain("The client's address");
		expect(emails.length).toBe(0);
	});
});

describe("Google Docs", () => {
	it("409 until Google is connected with Drive", async () => {
		const c = await write();
		const r = await api(`contracts/${c.id}/google`, { body: {} });
		expect(r.status).toBe(409);
	});
	it("copies the template Doc and replaces every placeholder with batchUpdate", async () => {
		await connectGoogle();
		await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('google_scopes', 'https://www.googleapis.com/auth/drive.file openid email')").run();
		const c = await write();
		const r = await api(`contracts/${c.id}/google`, { body: {} });
		expect(r.status).toBe(200);
		expect(r.data.url).toBe("https://docs.google.com/document/d/doc-1/edit");
		const batch = googleCalls.find((g) => g.path.includes(":batchUpdate"));
		const texts = Object.fromEntries(batch.body.requests.map((q) => [q.replaceAllText.containsText.text, q.replaceAllText.replaceText]));
		expect(texts["{{party_b_name}}"]).toBe("Ada Client");
		expect(texts["{{clauses}}"]).toContain("1. Who this is between");
		expect(texts["{{fee}}"]).toBe("£400.00");
		expect((await get(`contracts/${c.id}`)).data.contract.googleDocUrl).toContain("doc-1");
	});
});

describe("Dropbox Sign", () => {
	const DS_ENV = { ...EMAIL_ENV, DROPBOX_SIGN_API_KEY: DS_KEY };
	async function hmac(text) {
		const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(DS_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
		return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
	}
	async function hook(type, { hash, related = "" } = {}) {
		const time = "1767225600";
		const form = new FormData();
		form.set("json", JSON.stringify({ event: { event_time: time, event_type: type, event_hash: hash ?? (await hmac(time + type)), event_metadata: { related_signature_id: related } }, signature_request: { signature_request_id: "sr-1" } }));
		return call(new Request(`${BASE}/contracts/webhook/dropbox-sign`, { method: "POST", body: form }), DS_ENV);
	}

	it("sends through Dropbox Sign, and its checked events move the status once each", async () => {
		const c = await write();
		const sent = await api(`contracts/${c.id}/send`, { body: { via: "dropbox_sign" }, extraEnv: DS_ENV });
		expect(sent.status).toBe(200);
		expect(sent.data.contract.provider).toBe("dropbox_sign");
		expect(dropbox[0].path).toBe("/v3/signature_request/send");
		expect(emails.length).toBe(0);

		const bad = await hook("signature_request_all_signed", { hash: "0".repeat(64) });
		expect(bad.status).toBe(401);
		expect((await get(`contracts/${c.id}`)).data.contract.status).toBe("sent");

		const signed = await hook("signature_request_signed", { related: "sig-ada" });
		expect(signed.text).toBe("Hello API Event Received");
		expect((await tokens(c.id))[0].status).toBe("signed");

		const all = await hook("signature_request_all_signed");
		expect(all.text).toBe("Hello API Event Received");
		expect((await get(`contracts/${c.id}`)).data.contract.status).toBe("completed");
		// The same event again does nothing more
		const again = await hook("signature_request_all_signed");
		expect(again.text).toBe("Hello API Event Received");
		const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM contract_events WHERE contract_id = ? AND kind = 'provider'").bind(c.id).first("n");
		expect(n).toBe(2);
	});

	it("a declined event cancels it", async () => {
		const c = await write();
		await api(`contracts/${c.id}/send`, { body: { via: "dropbox_sign" }, extraEnv: DS_ENV });
		await hook("signature_request_declined", { related: "sig-ada" });
		expect((await get(`contracts/${c.id}`)).data.contract.status).toBe("cancelled");
	});
});

// Nova Desk's Contracts panel (/contracts/, 2 Nov 2026, the user: "make it work on nova desk too") sits beside the
// public addresses: a signer's own page (/contract/<token>) and Dropbox Sign's webhook (/contracts/webhook/…) must
// still reach src/contracts.js, never Nova Agent
describe("the Desk panel's addresses and the public ones side by side", () => {
	const page = (path, dest) => call(new Request(`${BASE}${path}`, { headers: { "Sec-Fetch-Dest": dest } }));
	it.each(["/contracts/", "/contracts", "/agent/contracts", "/agreements", "/contracts/?id=7&tab=sign"])("%s opened on its own opens the panel inside Nova Agent", async (path) => {
		const r = await page(path, "document");
		expect(r.status).toBe(302);
		const q = path.includes("?") ? path.slice(path.indexOf("?")) : "";
		expect(r.headers.get("Location")).toBe(`${BASE}/agent/?open=${encodeURIComponent("/contracts/" + q)}`);
	});
	it("inside Nova Agent the panel is itself", async () => {
		expect((await page("/contracts/", "iframe")).status).not.toBe(302);
	});
	it("a signer's page stays its own, opened in a browser", async () => {
		const c = await write();
		await api(`contracts/${c.id}/send`);
		const [ada] = await tokens(c.id);
		const r = await page(`/contract/${ada.token}`, "document");
		expect(r.status).toBe(200);
		expect(r.text).toContain(c.title);
	});
	it("Dropbox Sign's webhook still reaches its check (a bad hash is turned away, not sent to Nova Agent)", async () => {
		const form = new FormData();
		form.set("json", JSON.stringify({ event: { event_time: "1", event_type: "signature_request_sent", event_hash: "0".repeat(64) }, signature_request: { signature_request_id: "x" } }));
		const r = await call(new Request(`${BASE}/contracts/webhook/dropbox-sign`, { method: "POST", body: form, headers: { "Sec-Fetch-Dest": "document" } }), { ...EMAIL_ENV, DROPBOX_SIGN_API_KEY: DS_KEY });
		expect(r.status).toBe(401);
		const g = await page("/contracts/webhook/dropbox-sign", "document");
		expect(g.headers.get("Location") || "").not.toContain("open=%2Fcontracts%2Fwebhook");
	});
});
