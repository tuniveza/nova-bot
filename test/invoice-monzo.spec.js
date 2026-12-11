// Pay with Monzo (17 Oct 2026): the studio's Monzo link on the invoice, its page and its email, with
// the amount due now and the invoice number filled in, in the invoice's own theme.
import { describe, expect, it } from "vitest";
import { INVOICE_THEMES, invoiceDocument, monzoLink, stageEmail, stageSums } from "../src/invoicer.js";
import { invoiceEmailParts } from "../src/invoice-email.js";

const invoice = { number: "NS-0007", issueDate: "2026-10-16", dueDate: "2026-10-30", lines: [{ description: "Session", qty: 1, unitPence: 20000, totalPence: 20000 }], subtotalPence: 20000, vatPence: 0, totalPence: 20000, paidPence: 0, status: "sent", billTo: { name: "Tina" }, look: {} };
const settings = { monzo: { link: "https://monzo.me/novacane" } };

describe("the Monzo link", () => {
	it("a monzo.me name gets the amount and the reference; another Monzo link opens as it is", () => {
		expect(monzoLink({ link: "https://monzo.me/novacane" }, 10000, "NS-0007")).toBe("https://monzo.me/novacane/100.00?d=NS-0007");
		expect(monzoLink({ link: "monzo.me/novacane/" }, 4999, "NS-0007")).toBe("https://monzo.me/novacane/49.99?d=NS-0007");
		expect(monzoLink({ link: "https://monzo.com/pay/r/abc" }, 10000, "NS-0007")).toBe("https://monzo.com/pay/r/abc");
		expect(monzoLink({ link: "" }, 10000, "NS-0007")).toBe("");
		expect(monzoLink(undefined, 10000, "NS-0007")).toBe("");
	});
});

describe("on the invoice", () => {
	it("the client's page: a Pay with Monzo button for what's due now (the deposit), in the theme's blend", () => {
		const html = invoiceDocument(invoice, [], "deposit", settings, "2026-10-16", { page: { cardForm: "", nonce: "n" } });
		expect(html).toContain('href="https://monzo.me/novacane/100.00?d=NS-0007"');
		expect(html).toContain("Pay £100.00 with Monzo");
		expect(html).toContain('class="monzo"');
		expect(html).toMatch(/a\.monzo\{[^}]*background:var\(--blend\)/);
	});
	it("under a card button it's the same Monzo coral button (8 Nov 2026: no outline any more)", () => {
		const html = invoiceDocument(invoice, [], "balance", settings, "2026-10-16", { page: { cardForm: "<form><button>Pay by card</button></form>", nonce: "n" } });
		expect(html).toContain('class="monzo second"');
		expect(html).toContain("Pay £200.00 with Monzo");
		expect(html).not.toMatch(/a\.monzo\.second\{[^}]*color:var\(--accent\)/);
		expect(html).toMatch(/\.quickpay a\.monzo\.second\{--cg-tex:url\("[^"]*"\) 0 0\/64px 64px;color:#fff;background:var\(--cg-sheen\),var\(--cg-tex\),var\(--cg-neb\),linear-gradient\(135deg,color-mix\(in srgb,#FF4F40 72%,var\(--accent\)\)/);
	});
	it("in every theme and mode (the accent it takes is the theme's own)", () => {
		for (const t of INVOICE_THEMES)
			for (const mode of ["bright", "dark"]) {
				const html = invoiceDocument(invoice, [], "deposit", settings, "2026-10-16", { theme: t.id, mode });
				expect(html).toContain(`--accent:${mode === "dark" ? t.accentDark : t.accent}`);
				expect(html).toContain("monzo.me/novacane");
			}
	});
	it("on paper (the PDF): the link to type; never on a receipt; nothing when there's no link", () => {
		expect(invoiceDocument(invoice, [], "deposit", settings, "2026-10-16")).toContain('<span class="k">Monzo</span>');
		const paid = { ...invoice, paidPence: 20000, status: "paid" };
		expect(invoiceDocument(paid, [], "paid", settings, "2026-10-16")).not.toContain("monzo.me");
		expect(invoiceDocument(invoice, [], "deposit", {}, "2026-10-16")).not.toContain("monzo.me");
	});
});

describe("easy to pay on the client's page (18 Oct 2026)", () => {
	const bankSettings = { ...settings, bank: { accountName: "Neiman Brown", sortCode: "04-00-03", accountNumber: "12345678", note: "" } };
	const page = (sets, stage = "deposit", extra = {}) => invoiceDocument(invoice, [], stage, sets, "2026-10-16", { page: { cardForm: "", nonce: "n", ...extra } });
	it("a big Pay with Monzo button straight under the amount, saying what it does", () => {
		const html = page(bankSettings);
		const quick = html.indexOf('class="quickpay"');
		expect(quick).toBeGreaterThan(html.indexOf('class="amount'));
		expect(quick).toBeLessThan(html.indexOf("<table>"));
		expect(html).toContain('<a aria-describedby="quickpay-help" class="monzo" href="https://monzo.me/novacane/100.00?d=NS-0007"');
		expect(html).toContain('id="quickpay-help">Opens Monzo with £100.00 and NS-0007 filled in.<br>No Monzo? <a href="#bank">Pay by bank transfer</a>.');
		expect(html).toMatch(/\.quickpay a\.monzo,[^{]*\{[^}]*min-height:52px/);
		expect(html).toMatch(/a\.monzo:focus-visible[^{]*\{outline:3px solid/);
		// (one Monzo button on the page, 19 Oct 2026: How to pay has the bank details, not the button again)
		expect(html.split("Pay £100.00 with Monzo").length).toBe(2);
	});
	it("in Monzo's colours: a coral gradient, white words, no stripes, M's or sky (8 Nov 2026)", () => {
		const html = page(bankSettings);
		expect(html).toContain('<a aria-describedby="quickpay-help" class="monzo" href="https://monzo.me/novacane/100.00?d=NS-0007" rel="noopener">Pay £100.00 with Monzo</a>');
		expect(html).toMatch(/\.paynow a\.monzo,\.quickpay a\.monzo,\.quickpay a\.monzo\.second\{--cg-tex:url\("[^"]*"\) 0 0\/64px 64px;color:#fff;background:var\(--cg-sheen\),var\(--cg-tex\),var\(--cg-neb\),linear-gradient\(135deg,color-mix\(in srgb,#FF4F40 72%,var\(--accent\)\) 0%,color-mix\(in srgb,#FF6A4D 64%,var\(--accent\)\) 55%,color-mix\(in srgb,#FF9459 55%,var\(--accent2\)\) 100%\)/);
		for (const gone of ["mzgap", "mzwash", "mzcorners", "mzshine", "mzgrain", "nvsky", "M4.244"]) expect(html).not.toContain(gone);
		// (it comes after the theme's own button style, so it wins; a rise on hover, still for less motion)
		expect(html.lastIndexOf(".quickpay a.monzo.second{")).toBeGreaterThan(html.lastIndexOf(".quickpay a.monzo,.quickpay .paynow button{"));
		expect(html).toMatch(/\.quickpay a\.monzo:hover,\.quickpay a\.monzo\.second:hover\{filter:none;transform:translateY\(-1px\)/);
		expect(html).toContain("@media (prefers-reduced-motion:reduce){.paynow a.monzo{transition:none}");
		// (Cosmo Glass over both buttons, 8 Nov 2026: a band of light and a faint stone relief drawn as SVG;
		// still, and gone in forced colours)
		expect(html).toMatch(/:root\{--cg-sheen:linear-gradient\(180deg,rgba\(255,255,255,\.24\)[^}]*--cg-neb:linear-gradient\(transparent,transparent\)\}/);
		// (the stone's shading in each button's own colour, never black or white: its own texture on each)
		for (const sel of [/\.paynow form button,\.quickpay \.paynow form button\{--cg-tex:url\("data:image\/svg\+xml,([^"]+)"\)/, /\.quickpay a\.monzo\.second\{--cg-tex:url\("data:image\/svg\+xml,([^"]+)"\)/]) {
			const svg = decodeURIComponent(html.match(sel)[1]);
			expect(svg).toContain("feDiffuseLighting");
			expect(svg).not.toMatch(/values="0 0 0 0 (0|1) 0 0 0 0 (0|1) 0 0 0 0 (0|1) /);
		}
		// (rock, not cloud: no soft round glows in it)
		// (the stone in each button's own colour: laid on in overlay, never grey)
		expect(html).toMatch(/\.paynow form button,\.quickpay \.paynow form button\{[^}]*background-blend-mode:normal,overlay,normal,normal;/);
		expect(html).toMatch(/\.paynow a\.monzo,\.quickpay a\.monzo,\.quickpay a\.monzo\.second\{[^}]*background-blend-mode:normal,overlay,normal,normal;/);
		expect(html.match(/:root\{--cg-sheen[^}]*\}/)[0]).not.toContain("radial");
		expect(html).toContain("@media (forced-colors:active){:root{--cg-sheen:none;--cg-neb:none}");
	});
	it("the pay buttons centred under the amount; the card button in Stripe's look, tinted with the theme (8 Nov 2026)", () => {
		const html = invoiceDocument(invoice, [], "deposit", bankSettings, "2026-10-16", { page: { cardForm: "<form><button>Pay by card</button></form>", nonce: "n" } });
		expect(html).toContain('<div class="paynow"><form><button>Pay by card</button></form><a ');
		expect(html).toMatch(/\.quickpay\{display:flex;flex-direction:column;align-items:center;[^}]*text-align:center\}/);
		expect(html).toContain(".quickpay .paynow{margin:0;justify-content:center}");
		expect(html).not.toMatch(/\.quickpay[^{]*\{[^}]*flex-end/);
		// (Stripe's blurple, a little of the theme's two colours mixed in; white words, a padlock before them)
		expect(html).toMatch(/\.quickpay \.paynow form button\{[^}]*color:#fff;background:var\(--cg-sheen\),var\(--cg-tex\),var\(--cg-neb\),linear-gradient\(180deg,color-mix\(in srgb,#7A73FF 72%,var\(--accent\)\) 0%,color-mix\(in srgb,#635BFF 55%,var\(--accent2\)\) 100%\)/);
		expect(html).toMatch(/\.paynow form button::before\{content:"";[^}]*mask:url\("data:image\/svg\+xml,/);
		expect(html.lastIndexOf(".quickpay .paynow form button{")).toBeGreaterThan(html.lastIndexOf(".quickpay a.monzo,.quickpay .paynow button{"));
	});
	it("no bank details: no bank line; a Monzo payment link (no amount): just 'Opens Monzo to pay.'", () => {
		expect(page(settings)).not.toContain("No Monzo?");
		expect(page({ monzo: { link: "https://monzo.com/pay/r/abc" } })).toContain('id="quickpay-help">Opens Monzo to pay.</p>');
	});
	it("Copy buttons by the sort code, account number and reference (shown by the script where it can copy)", () => {
		const html = page(bankSettings);
		expect(html).toContain('data-copy="040003" aria-label="Copy sort code" hidden>Copy</button>');
		expect(html).toContain('data-copy="12345678" aria-label="Copy account number" hidden>Copy</button>');
		expect(html).toContain('data-copy="NS-0007" aria-label="Copy reference" hidden>Copy</button>');
		expect(html).toContain('role="status" aria-live="polite"');
	});
	it("not on paper, a receipt, or with nothing due", () => {
		const paper = invoiceDocument(invoice, [], "deposit", bankSettings, "2026-10-16");
		expect(paper).not.toContain('class="quickpay"');
		expect(paper).not.toContain('class="copy"');
		expect(page(bankSettings, "paid")).not.toContain('class="quickpay"');
		expect(page({})).not.toContain('class="quickpay"');
	});
});

describe("in the emails", () => {
	it("the stage email's words", () => {
		const e = stageEmail(invoice, stageSums(invoice, [], "deposit", "2026-10-16"), "deposit", settings);
		expect(e.body).toContain("Or pay with Monzo: https://monzo.me/novacane/100.00?d=NS-0007");
	});
	it("the emailed invoice: an outline button in the theme's accent, and the plain-text twin", () => {
		const night = INVOICE_THEMES.find((t) => t.id === "night");
		const e = invoiceEmailParts({ invoice, stage: "deposit", settings: { ...settings, invoiceTheme: "night" }, today: "2026-10-16", base: "https://novacane.test", link: "https://novacane.test/invoice/x" });
		expect(e.html).toContain("Pay £100.00 with Monzo");
		expect(e.html).toContain(`border:1.5px solid ${night.accent}`);
		expect(e.text).toContain("Pay with Monzo: https://monzo.me/novacane/100.00?d=NS-0007");
		const receipt = invoiceEmailParts({ invoice: { ...invoice, paidPence: 20000, status: "paid" }, stage: "paid", settings, today: "2026-10-16", base: "https://novacane.test", link: "x" });
		expect(receipt.text).not.toContain("Monzo");
	});
});
