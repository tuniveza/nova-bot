// NovaBot booking for people: book_session (Portal's staff chat) and the
// booking card on the website. Both go straight into Google Calendar and email
// a confirmation with a link to pay the deposit.

import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { STAFF_AUTH, STAFF_COOKIE } from "./sign-in.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src";
import { bookSession, canBookSessions } from "../src/nova/book-session.js";
import { changeExtras, checkoutExpired, createBooking, expireHolds, getBooking, paymentReceived } from "../src/nova/bookings.js";
import { getType } from "../src/nova/studio.js";
import { BASE, clearTables, connectGoogle, installFakes, says, toolUse, ukDay, ukEvent, ukIso } from "./fakes.js";

const RAP_2 = 64806309;
const VOICE_1H = 12738216;

let fakes;
let ip;
beforeEach(async () => {
  await clearTables();
  fakes = installFakes();
  await connectGoogle();
  ip = `192.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
});
afterEach(() => vi.restoreAllMocks());

const person = { first_name: "Ola", last_name: "Ade", email: "ola@example.com", phone: "07700 900456" };

describe("book_session", () => {
  it("is only offered when Google and Stripe are connected", async () => {
    expect(await canBookSessions(env)).toBe(true);
    await env.DB.prepare("DELETE FROM settings WHERE key LIKE 'google_%'").run();
    expect(await canBookSessions(env)).toBe(false);
    const out = await bookSession(env, { session_type_id: RAP_2, date: ukDay(10), time: "14:00", ...person }, { ip });
    expect(out.ok).toBe(false);
  });

  it("HOLDS it (not booked) in the held calendar and emails the deposit link; booked only once it's paid", async () => {
    const day = ukDay(10);
    const out = await bookSession(env, { session_type_id: RAP_2, date: day, time: "2pm", ...person, notes: "Bringing a guitarist" }, { ip, chatId: "chat-12345678" });
    expect(out.ok).toBe(true);
    expect(out.payFirst).toBe(true);
    expect(out.message).toMatch(/^Held \(#\d+\), NOT booked/);
    expect(out.customer).not.toMatch(/^Booked/);
    const b = await getBooking(env, out.booked.id);
    expect(b).toMatchObject({ status: "hold", source: "chat", paid_pence: 0, deposit_pence: 10000, starts_at: ukIso(day, "14:00"), notes: "Bringing a guitarist", chat_id: "chat-12345678" });
    // Held for a day, never past the session
    expect(Date.parse(b.hold_until) - Date.now()).toBeGreaterThan(23.9 * 3_600_000);
    // In the held calendar: red, "free" (never blocks the schedule), tentative, NOT PAID first
    const event = fakes.google.events.get(b.event_id);
    expect(fakes.google.where.get(b.event_id)).toBe("held");
    expect(event).toMatchObject({ status: "tentative", transparency: "transparent", colorId: "11" });
    expect(event.summary).toMatch(/^⛔ HELD · NOT PAID · Ola Ade/);
    // The email asks for the deposit; it never says "booked in"
    const email = fakes.google.emails[0];
    expect(email.subject).toMatch(/^Pay your deposit/);
    expect(email.text).toContain("isn't booked until the deposit is paid");
    expect(email.text).toContain(`${BASE}/pay/${b.token}?for=deposit`);

    // The deposit comes in: booked, into the studio's calendar, "You're booked in"
    await paymentReceived(env, { bookingId: b.id, amountPence: 10000, stripeId: "pi_held_1", purpose: "deposit" });
    const paid = await getBooking(env, b.id);
    expect(paid).toMatchObject({ status: "booked", hold_until: null, paid_pence: 10000 });
    expect(fakes.google.where.get(b.event_id)).toBe("main");
    expect(fakes.google.events.get(b.event_id)).toMatchObject({ status: "confirmed", transparency: "opaque", colorId: "9" });
    expect(fakes.google.events.get(b.event_id).summary).toMatch(/^✅ BOOKED · DEPOSIT PAID · Ola Ade/);
    expect(fakes.google.emails.at(-1).subject).toMatch(/^You're booked in/);
  });

  it("a held one marked paid by staff (cash) is booked too", async () => {
    const out = await bookSession(env, { session_type_id: RAP_2, date: ukDay(11), time: "14:00", ...person }, { ip: "staff", staff: true });
    const b = await getBooking(env, out.booked.id);
    // Made by staff: held until staff decide (no time limit)
    expect(b).toMatchObject({ status: "hold", hold_until: null });
    const { booking, lines } = await changeExtras(env, b, { paid: true });
    expect(booking).toMatchObject({ status: "booked", hold_until: null });
    expect(lines.join(" ")).toContain("it's booked now");
    expect(fakes.google.where.get(b.event_id)).toBe("main");
    expect(fakes.google.events.get(b.event_id).summary).toMatch(/^✅ BOOKED · PAID IN FULL/);
  });

  it("an older booking with nothing paid goes back to HELD, once, with no email to the client", async () => {
    // Booked before the rule, deposit never paid (like Mehmet's)
    const { booking: old } = await createBooking(env, { type: getType(RAP_2), date: ukDay(3), time: "20:00", person: { firstName: "Mehmet", lastName: "Suleyman", email: "m@example.com" }, source: "chat", status: "booked", skipCheck: true });
    // …and one that's paid its deposit, which stays booked
    const { booking: paidOne } = await createBooking(env, { type: getType(RAP_2), date: ukDay(4), time: "12:00", person: { firstName: "Sam", lastName: "Paid", email: "s@example.com" }, source: "website", status: "booked", skipCheck: true });
    await env.DB.prepare("UPDATE bookings SET paid_pence = deposit_pence WHERE id = ?").bind(paidOne.id).run();
    fakes.google.emails.length = 0;

    await expireHolds(env);
    const held = await getBooking(env, old.id);
    expect(held).toMatchObject({ status: "hold", hold_until: null });
    expect(fakes.google.where.get(old.event_id)).toBe("held");
    expect(fakes.google.events.get(old.event_id).summary).toMatch(/^⛔ HELD · NOT PAID · Mehmet Suleyman/);
    expect((await getBooking(env, paidOne.id)).status).toBe("booked");
    expect(fakes.google.emails.some((m) => /m@example\.com/.test(m.to))).toBe(false);

    // Only once: a later run leaves things alone, and no time limit lets it go
    await env.DB.prepare("UPDATE bookings SET status = 'booked' WHERE id = ?").bind(old.id).run();
    await expireHolds(env, Date.now() + 7 * 86_400_000 - 3_600_000);
    expect((await getBooking(env, old.id)).status).toBe("booked");
  });

  it("a chat hold isn't let go when a checkout page closes; only when its own time runs out", async () => {
    const out = await bookSession(env, { session_type_id: RAP_2, date: ukDay(10), time: "14:00", ...person }, { ip });
    const b = await getBooking(env, out.booked.id);
    await checkoutExpired(env, { bookingId: b.id, checkoutId: null });
    expect((await getBooking(env, b.id)).status).toBe("hold");
    fakes.google.emails.length = 0;
    await expireHolds(env, Date.parse(b.hold_until) + 60_000);
    expect((await getBooking(env, b.id)).status).toBe("expired");
    // The customer hears it was let go (not booked, nothing charged), with a way to book again
    const mail = fakes.google.emails.find((m) => m.to.includes("ola@example.com"));
    expect(mail.subject).toMatch(/^Not booked: your held time on .+ has been let go$/);
    expect(mail.text).toContain("the deposit wasn't paid in time");
    expect(mail.text).toContain(`${BASE}/book?session=${RAP_2}`);
  });

  it("doesn't book the same session twice", async () => {
    const input = { session_type_id: RAP_2, date: ukDay(10), time: "14:00", ...person };
    await bookSession(env, input, { ip });
    const again = await bookSession(env, input, { ip });
    expect(again.message).toContain("Already held");
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM bookings").first()).n).toBe(1);
  });

  it("says when the time has just been taken", async () => {
    const day = ukDay(10);
    fakes.google.add(ukEvent(day, "14:00", "15:00"));
    const out = await bookSession(env, { session_type_id: VOICE_1H, date: day, time: "14:00", ...person }, { ip });
    expect(out).toMatchObject({ ok: false, field: "time" });
    expect(out.message).toContain("check_availability");
  });

  it("says which box needs fixing, in words for the customer", async () => {
    const base = { session_type_id: RAP_2, date: ukDay(10), time: "14:00", ...person };
    expect(await bookSession(env, { ...base, email: "ola@" }, { ip })).toMatchObject({ ok: false, field: "email" });
    expect(await bookSession(env, { ...base, last_name: "" }, { ip })).toMatchObject({ ok: false, field: "name" });
    expect(await bookSession(env, { ...base, phone: " " }, { ip })).toMatchObject({ ok: false, field: "phone" });
  });

  it("books at most 2 sessions per visitor a day on the website, but staff have no limit", async () => {
    for (let i = 0; i < 2; i++) expect((await bookSession(env, { session_type_id: VOICE_1H, date: ukDay(10 + i), time: "11:00", ...person }, { ip })).ok).toBe(true);
    const third = await bookSession(env, { session_type_id: VOICE_1H, date: ukDay(13), time: "11:00", ...person }, { ip });
    expect(third.ok).toBe(false);
    expect(third.url).toContain("/book?session=");
    expect((await bookSession(env, { session_type_id: VOICE_1H, date: ukDay(14), time: "11:00", ...person }, { ip, staff: true })).ok).toBe(true);
  });

  it("works from Portal's staff chat", async () => {
    const cookie = STAFF_COOKIE; // signed in with Portal (test/sign-in.js)
    fakes.claude.replies.push(toolUse("book_session", { session_type_id: RAP_2, date: ukDay(10), time: "14:00", ...person }), says("Booked! Ola's confirmation is on its way."));
    const ctx = createExecutionContext();
    const res = await worker.fetch(
      new Request(`${BASE}/app/api/chat`, { method: "POST", headers: { Origin: BASE, Cookie: cookie, "Content-Type": "application/json" }, body: JSON.stringify({ messages: [{ role: "user", content: "Book Ola in for rap 2 songs" }] }) }),
      env,
      ctx
    );
    await waitOnExecutionContext(ctx);
    expect((await res.json()).reply).toContain("Booked");
    const toolNames = fakes.claude.calls[0].tools.map((t) => t.name);
    expect(toolNames).toEqual(expect.arrayContaining(["book_session", "find_bookings", "cancel_booking", "send_payment_link", "refund_payment"]));
    expect((await env.DB.prepare("SELECT source FROM bookings").first()).source).toBe("staff");
  });
});

describe("the website's booking card", () => {
  async function card(path, body) {
    const ctx = createExecutionContext();
    const res = await worker.fetch(
      new Request(BASE.replace("novacane-worker.test", "x") + path, { method: "POST", headers: { Origin: "https://novacane.co.uk", "CF-Connecting-IP": ip, "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      env,
      ctx
    );
    await waitOnExecutionContext(ctx);
    return res.json();
  }

  it("opens with every session, and none when booking isn't connected", async () => {
    const { form } = await card("/booking-form/open", { session_type_id: RAP_2, first_name: "Ola" });
    expect(form.sessions).toHaveLength(13);
    expect(form).toMatchObject({ session_type_id: RAP_2, first_name: "Ola" });
    await env.DB.prepare("DELETE FROM settings WHERE key LIKE 'google_%'").run();
    expect((await card("/booking-form/open", {})).form).toBeNull();
  });

  it("shows free times and books, offering to pay the deposit straight away", async () => {
    const day = ukDay(10);
    const { times } = await card("/booking-form/times", { session_type_id: VOICE_1H, date: day });
    expect(times[0]).toBe("10:00");
    const out = await card("/booking-form/book", { chatId: "chat-abcdefgh", session_type_id: VOICE_1H, date: day, time: "10:00", ...person });
    expect(out.ok).toBe(true);
    expect(out.message).toContain("£40 deposit");
    const b = await env.DB.prepare("SELECT * FROM bookings").first();
    expect(out.pay).toEqual({ url: `${BASE}/pay/${b.token}?for=deposit`, label: "Pay the £40 deposit now" });
  });
});
