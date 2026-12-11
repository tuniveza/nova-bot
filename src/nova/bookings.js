// The booking engine: making, paying for, moving and cancelling bookings.
//
// Every booking is a row in the bookings table and an event in the studio's
// Google Calendar (google.js), kept in step:
//
//   hold       HELD, NOT PAID, NOT BOOKED. Waiting for the deposit (or the full price). Its
//              event is in the separate held calendar (google.js), red and "free", so it
//              never blocks the studio's schedule; Nova still keeps the time from anyone else.
//              Website checkout: let go after CHECKOUT_HOLD_MINUTES. Chat: after
//              DEPOSIT_HOLD_HOURS. Made by staff, or an older unpaid booking: until staff decide.
//   booked     paid: the deposit or the full price is in. Only then is it confirmed and in
//              the studio's calendar (the user, 22 Nov 2026: "a booking can only be confirmed
//              and booked in calendar once a deposit or full payment is paid")
//   cancelled  greyed out and free in the calendar
//   expired    a hold that was never paid for
//
// Money goes through Stripe (stripe.js); every payment, refund and "marked paid"
// is in the payments table. Emails go through Gmail (emails.js). Staff phones hear
// about everything that matters (push.js).
//
// TEST bookings (test = 1, made by an admin in Portal → Admin → Test booking, see
// test-booking.js) go through the same engine, with safe edges: no staff alerts, no
// emails (but the one the admin asks for, to themselves), never a real payment or
// refund, no referral, and they don't block customers' times unless the admin chose to.

import { calendarTouched, dayInWords, freeSlot, publicUrl, ukToday } from "./booking.js";
import { calendarChanged } from "./club-calendar.js";
import { calendarOwn, calendarOwnAccount, connectedAccount, deleteEvent, insertEvent, moveEvent, patchEvent, sendEmail } from "./google.js";
import { manageLink, moneyState, sendBookingEmail } from "./emails.js";
import { notifyPhones } from "../push.js";
import { emailRecipients } from "../enquiries.js";
import { clientsAfterBooking } from "../clients.js";
import { markBookingsChanged } from "../booking-actions.js";
import { createCheckout, expireCheckout, refund, stripeOffline, stripeReady } from "./stripe.js";
import {
  CANCEL_NOTICE_HOURS,
  CHECKOUT_HOLD_MINUTES,
  DEPOSIT_HOLD_HOURS,
  CUSTOMER_CANCEL_REFUNDS,
  CUSTOMER_MOVE_HOURS,
  REMINDER_HOURS,
  STUDIO,
  TIME_ZONE,
  depositFor,
  getType,
  money,
  pence,
  ukToMs,
  whenInWords,
} from "./studio.js";

const EMAIL_PATTERN = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
export const isEmail = (s) => EMAIL_PATTERN.test(String(s || ""));

// ===== READING =====

export async function getBooking(env, id) {
  if (!Number.isInteger(Number(id)) || Number(id) <= 0) return null;
  return env.DB.prepare("SELECT * FROM bookings WHERE id = ?").bind(Number(id)).first();
}

export async function getBookingByToken(env, token) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(String(token || ""))) return null;
  return env.DB.prepare("SELECT * FROM bookings WHERE token = ?").bind(token).first();
}

export const fullName = (b) => `${b.first_name} ${b.last_name}`.trim();
export const when = (b) => whenInWords(b.starts_at, b.ends_at);

// "#12: Saturday 31 October 2026, 17:00–21:00, Dana Hollis, Rap Package…, email…, phone…, £100 of £200 paid"
export function describe(b) {
  const { net } = moneyState(b);
  const paid = net <= 0 ? "nothing paid" : net >= b.price_pence ? `paid in full (${money(net)})` : `${money(net)} of ${money(b.price_pence)} paid`;
  return [
    `#${b.id}: ${when(b)}`,
    fullName(b),
    b.session,
    b.email ? `email ${b.email}` : "",
    b.phone ? `phone ${b.phone}` : "",
    paid,
    b.status === "hold" ? "HELD, NOT PAID: not booked until the deposit is paid" : b.status !== "booked" ? `status ${b.status}` : "",
    b.notes ? `notes: "${String(b.notes).slice(0, 100)}"` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

// The lines for a staff notification or the Alerts tab
export function bookingLines(b) {
  const { net, balanceDue } = moneyState(b);
  return [
    b.status === "hold" && `HELD · NOT PAID: not booked until the deposit is paid${b.hold_until ? ` (let go ${whenInWords(b.hold_until)} if not)` : ""}`,
    b.session,
    `${when(b)} (#${b.id})`,
    `Name: ${fullName(b)}`,
    b.phone && `Phone: ${b.phone}`,
    `Email: ${b.email}`,
    `Price: ${money(b.price_pence)}`,
    net > 0 ? `Paid: ${money(net)}${balanceDue > 0 ? `, ${money(balanceDue)} to pay` : " (in full)"}` : "Paid: nothing yet",
    b.referral_code && `Referral code: ${b.referral_code}`,
    b.notes && `Notes: ${b.notes}`,
  ].filter(Boolean);
}

async function tellStaff(env, b, title, extraLines = []) {
  // A test booking never reaches staff phones (the test page sends its own, to the admin only)
  if (b.test) return;
  try {
    await notifyPhones(env, {
      title,
      body: [...extraLines, ...bookingLines(b)].join("\n"),
      url: b.event_link || "/portal/",
      appointmentId: b.id,
    });
  } catch (err) {
    console.log("Couldn't tell staff:", err);
  }
  await tellCalendarOwner(env, b, title, extraLines);
  await tellStudioInbox(env, b, title, extraLines);
}

// The studio's inbox (ENQUIRY_EMAIL_TO, hello@ → the info@ mailbox) gets every booking alert too:
// new, paid, moved, cancelled, from the chat, the booking page or staff (the user, 19 Nov 2026:
// the people reading info@ "should still get enquiry and bookings"; only the reports stay away)
async function tellStudioInbox(env, b, title, extraLines = []) {
  const to = emailRecipients(env).join(", ");
  if (!to) return false;
  try {
    await sendEmail(env, { to, ...bookingAlert(b, title, extraLines) });
    return true;
  } catch (err) {
    console.log("Couldn't email the studio's inbox:", String(err?.message || err).slice(0, 200));
    return false;
  }
}

// One booking alert email: its subject, words and HTML
function bookingAlert(b, title, extraLines = []) {
  const lines = [
    ...extraLines,
    "",
    ...bookingLines(b),
    "",
    ...(b.event_link && b.status !== "cancelled" ? [`In your Google Calendar: ${b.event_link}`] : []),
    "Change or cancel it in Portal (not in Google Calendar), so the client is emailed.",
  ];
  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<div style="font:15px/1.5 system-ui,sans-serif"><p><b>${esc(title)}</b></p>${lines.map((l) => (l ? `<div>${esc(l).replace(/(https:\/\/\S+)/g, '<a href="$1">$1</a>')}</div>` : "<br>")).join("")}</div>`;
  return { subject: `Nova: ${title}`, text: [title, "", ...lines].join("\n"), html };
}

// Calendar uses someone's own Google account (Portal → Admin → Google → Calendar account): they get
// an email about each booking too, so they see it even without Nova Agent on their phone
export async function tellCalendarOwner(env, b, title, extraLines = []) {
  if (b.test) return false;
  try {
    if (!(await calendarOwn(env))) return false;
    const to = await calendarOwnAccount(env);
    if (!to || to.toLowerCase() === String(await connectedAccount(env)).toLowerCase()) return false;
    await sendEmail(env, { to, ...bookingAlert(b, title, extraLines) });
    return true;
  } catch (err) {
    console.log("Couldn't email the calendar's owner:", String(err?.message || err).slice(0, 200));
    return false;
  }
}

// ===== THE CALENDAR EVENT =====

// The booking's stage, first in its calendar event's title so it shows at a glance in Google
// Calendar (the user, 27 Oct 2026: "make sure that all booking stages show up")
export function stageOf(b) {
  if (b.status === "cancelled") return "CANCELLED";
  if (b.status === "expired") return "DIDN'T PAY (hold let go)";
  if (b.status === "hold") return "HELD · NOT PAID";
  const { net, balanceDue } = moneyState(b);
  if (net <= 0) return "BOOKED · NOT PAID";
  return balanceDue > 0 ? "BOOKED · DEPOSIT PAID" : "BOOKED · PAID IN FULL";
}

// The stage as one word, for the apps: held | deposit | paid | unpaid | cancelled | expired
export function stageKey(b) {
  if (b.status !== "booked") return b.status === "hold" ? "held" : b.status;
  const { net, balanceDue } = moneyState(b);
  return net <= 0 ? "unpaid" : balanceDue > 0 ? "deposit" : "paid";
}

// A mark before the stage in Google Calendar, so each stage is seen at a glance
const STAGE_MARK = { held: "⛔", deposit: "✅", paid: "✅", unpaid: "⚠️", cancelled: "✖", expired: "✖" };
// Google Calendar's event colours: red held, blue deposit paid, green paid in full, orange
// booked but marked unpaid, grey for anything gone or a test
const STAGE_COLOUR = { held: "11", deposit: "9", paid: "10", unpaid: "6", cancelled: "8", expired: "8" };

export function eventFor(env, b) {
  const hold = b.status === "hold";
  // Cancelled, or the deposit never came: the event stays, greyed out and "free", so it's still
  // seen but never blocks the time (bookings.js keeps it rather than deleting it)
  const gone = b.status === "cancelled" || b.status === "expired";
  const test = Boolean(b.test);
  const stage = stageKey(b);
  const { net, balanceDue, depositDue } = moneyState(b);
  const paid = net <= 0 ? "Not paid" : balanceDue > 0 ? `${money(net)} paid, ${money(balanceDue)} due` : "Paid in full";
  return {
    summary: `${test ? "TEST · " : ""}${STAGE_MARK[stage] || ""} ${stageOf(b)} · ${fullName(b)} · ${b.session}`.replace(/^ /, ""),
    description: [
      ...(test ? [`TEST BOOKING: not a real client. Made in Portal → Admin → Test booking; it removes itself within 24 hours.${b.test_blocks ? "" : " It doesn't block this time for customers."}`, ""] : []),
      ...(hold
        ? [
            `NOT BOOKED: held until the ${money(depositDue)} deposit (or the full price) is paid. It moves into the studio's calendar once it is.`,
            b.hold_until ? `Let go ${whenInWords(b.hold_until)} if not paid.` : "Held until staff decide (Portal).",
            "",
          ]
        : []),
      ...(b.status === "cancelled" ? [`Cancelled${b.cancel_reason ? ` (${String(b.cancel_reason).replace(/^customer\b/, "by the customer").replace(/^staff\b/, "by staff")})` : ""}. This time is free for other bookings.`, ""] : []),
      ...(b.status === "expired" ? ["The deposit wasn't paid in time, so the hold was let go. This time is free for other bookings.", ""] : []),
      `Booking #${b.id} (${b.source})`,
      `Phone: ${b.phone || "-"}`,
      `Email: ${b.email}`,
      `Price: ${money(b.price_pence)} · ${paid}`,
      b.refunded_pence > 0 ? `Refunded: ${money(b.refunded_pence)}` : "",
      b.referral_code ? `Referral code: ${b.referral_code}` : "",
      b.notes ? `Notes: ${b.notes}` : "",
      "",
      `Customer's page: ${manageLink(env, b)}`,
      "Manage it in Portal (change it there, not here, so the customer is emailed).",
    ]
      .filter((l, i, all) => l !== "" || (i > 0 && all[i - 1] !== ""))
      .join("\n"),
    start: { dateTime: b.starts_at, timeZone: TIME_ZONE },
    end: { dateTime: b.ends_at, timeZone: TIME_ZONE },
    location: STUDIO.address,
    status: hold ? "tentative" : "confirmed",
    colorId: test ? "8" : STAGE_COLOUR[stage] || "9",
    // "Free" in Google Calendar: anything gone, a held (unpaid) booking (it mustn't block the
    // schedule), and a test booking (unless the admin chose to let it block)
    transparency: gone || hold || (test && !b.test_blocks) ? "transparent" : "opaque",
    extendedProperties: { private: { novaBooking: String(b.id), ...(test ? { novaTest: "1" } : {}) } },
    // A day before and an hour before, on the phone (Google Calendar's app); none once it's off
    // (none while it's held: it isn't booked)
    reminders: test ? { useDefault: true } : gone || hold ? { useDefault: false, overrides: [] } : { useDefault: false, overrides: [{ method: "popup", minutes: 1440 }, { method: "popup", minutes: 60 }] },
  };
}

// Calendar now uses another Google account (src/google/calendar-account.js): every booking still to
// come goes into its calendar, and out of the old one. `to` / `from`: "main" or "calendar" (the
// account each is in); `from` null when the old one can't be reached any more. -> the bookings moved
export async function moveBookingsToCalendar(env, { to, from }) {
  const { results } = await env.DB.prepare("SELECT * FROM bookings WHERE status IN ('hold', 'booked') AND ends_at > ? ORDER BY starts_at").bind(new Date().toISOString()).all();
  const moved = [];
  for (const b of results) {
    try {
      const held = b.status === "hold";
      const event = await insertEvent(env, eventFor(env, b), { as: to, held });
      await env.DB.prepare("UPDATE bookings SET event_id = ?, event_link = ? WHERE id = ?").bind(event.id, event.htmlLink || null, b.id).run();
      if (from && b.event_id) await deleteEvent(env, b.event_id, { as: from, held }).catch((err) => console.log(`Couldn't take booking #${b.id} out of the old calendar:`, err?.message));
      moved.push({ ...b, event_id: event.id, event_link: event.htmlLink || null });
    } catch (err) {
      console.log(`Couldn't put booking #${b.id} into the new calendar:`, err?.message);
    }
  }
  if (moved.length) await touched(env);
  return { moved, missed: results.length - moved.length };
}

// The calendar changed: free times are looked up afresh, and Nova Club and Nova Agent (its /next
// says when the bookings last changed) hear straight away
async function touched(env) {
  calendarTouched();
  await calendarChanged(env).catch((err) => console.log("Couldn't mark the Nova Club calendar as changed:", err));
  await markBookingsChanged(env).catch((err) => console.log("Couldn't note that the bookings changed:", err?.name));
}

// A booking was made or changed: the client list follows (its client and session; src/clients.js)
const noteClient = (env, b) => clientsAfterBooking(env, b);

const notThere = (err) => err?.status === 404 || err?.status === 410;

// Bring the booking's calendar event up to date, in the right calendar: the held calendar while
// it's held, the studio's once it's booked. Cancelled or let go: it stays where it was.
async function syncEvent(env, b) {
  if (!b.event_id) return;
  const event = eventFor(env, b);
  const want = b.status === "hold" ? "held" : b.status === "booked" ? "main" : null;
  const first = want || (b.status === "expired" ? "held" : "main");
  try {
    await patchEvent(env, b.event_id, event, { held: first === "held" });
    return;
  } catch (err) {
    if (!notThere(err)) throw err;
  }
  // Not where it should be: it's in the other calendar
  if (want) {
    await moveEvent(env, b.event_id, { toHeld: want === "held" });
    await patchEvent(env, b.event_id, event, { held: want === "held" });
  } else {
    await patchEvent(env, b.event_id, event, { held: first !== "held" });
  }
}

// Take a booking's event out of whichever calendar it's in
async function deleteBookingEvent(env, b) {
  if (!b.event_id) return;
  await deleteEvent(env, b.event_id, { held: b.status === "hold" || b.status === "expired" });
  await deleteEvent(env, b.event_id, { held: !(b.status === "hold" || b.status === "expired") });
}

// ===== MAKING A BOOKING =====

// How long a new hold lasts: website checkout CHECKOUT_HOLD_MINUTES (+10 for Stripe's webhook);
// the chat DEPOSIT_HOLD_HOURS, never past the session's start; staff: until staff decide (null)
export function holdUntilFor(source, startsAt, now = Date.now()) {
  if (source === "website") return new Date(now + (CHECKOUT_HOLD_MINUTES + 10) * 60_000).toISOString();
  if (source === "staff") return null;
  return new Date(Math.min(now + DEPOSIT_HOLD_HOURS * 3_600_000, Date.parse(startsAt))).toISOString();
}

// Make a booking. Every new booking starts HELD (status "hold"), unpaid, in the held calendar;
// it's booked once the deposit or the full price is paid (paymentReceived, changeExtras).
// Every route a booking is made by (book-page.js, book-session.js, booking-changes.js) asks for
// "hold"; only test-booking.js (and the tests' own set-ups) start one as "booked".
// The time must already have been checked with freeSlot(); it's checked once more
// here, just before the calendar event goes in.
// `test` ({ by: staff id, blocks }) makes a TEST booking (test-booking.js): flagged, no referral.
// `keepOnClash` keeps it even if another booking overlaps (a booking that already exists elsewhere: both stay).
// Returns { booking } or { problem, taken? }.
export async function createBooking(env, { type, date, time, person, source, status = "hold", notes = "", referralCode = "", chatId = null, sender = null, pricePence = null, skipCheck = false, keepOnClash = false, test = null }) {
  if (!skipCheck) {
    const slot = await freeSlot(env, { date, time }, ukToday(), { type });
    if (slot.problem) return { problem: slot.problem, taken: Boolean(slot.taken) };
  }
  const startsAt = new Date(ukToMs(date, time)).toISOString();
  const endsAt = new Date(Date.parse(startsAt) + type.duration * 60_000).toISOString();
  const price = pricePence ?? pence(type.price);
  const now = new Date().toISOString();
  const holdUntil = status === "hold" ? holdUntilFor(source, startsAt) : null;
  const token = newToken();

  const { meta } = await env.DB.prepare(
    `INSERT INTO bookings (token, status, source, type_id, session, duration, changeover, starts_at, ends_at, first_name, last_name, email, phone, notes,
       price_pence, deposit_pence, hold_until, referral_code, chat_id, sender, created_at, updated_at, test, test_by, test_blocks)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      token, status, source, type.id, type.name, type.duration, type.changeover || 0, startsAt, endsAt,
      person.firstName, person.lastName, person.email.toLowerCase(), person.phone || null, notes || null,
      price, depositFor(price), holdUntil, test ? null : referralCode || null, chatId, sender, now, now,
      test ? 1 : 0, test ? String(test.by) : null, test && test.blocks ? 1 : 0
    )
    .run();
  let b = await getBooking(env, meta.last_row_id);

  // Into the calendar. If that fails, the booking doesn't exist.
  try {
    const event = await insertEvent(env, eventFor(env, b), { held: b.status === "hold" });
    await env.DB.prepare("UPDATE bookings SET event_id = ?, event_link = ? WHERE id = ?").bind(event.id, event.htmlLink || null, b.id).run();
    b = { ...b, event_id: event.id, event_link: event.htmlLink || null };
  } catch (err) {
    console.log("Couldn't put the booking in Google Calendar:", err);
    await env.DB.prepare("DELETE FROM bookings WHERE id = ?").bind(b.id).run();
    return { problem: "The studio calendar couldn't be reached just now, so nothing was booked. Please try again in a minute." };
  }
  await touched(env);

  // Another booking may have landed in the same moment: keep the first, let this one go
  // (test bookings that don't block times don't count)
  const mine = [Date.parse(startsAt), Date.parse(endsAt) + (type.changeover || 0) * 60_000];
  const { results: near } = await env.DB.prepare(
    "SELECT starts_at, ends_at, changeover FROM bookings WHERE id < ? AND status IN ('hold', 'booked') AND (test = 0 OR test_blocks = 1) AND starts_at < ? AND ends_at > ?"
  )
    .bind(b.id, new Date(mine[1]).toISOString(), new Date(mine[0] - 86_400_000).toISOString())
    .all();
  const clash = !keepOnClash && near.some((o) => Date.parse(o.starts_at) < mine[1] && Date.parse(o.ends_at) + (o.changeover || 0) * 60_000 > mine[0]);
  if (clash) {
    await deleteBookingEvent(env, b).catch(() => {});
    await env.DB.prepare("UPDATE bookings SET status = 'expired', updated_at = ? WHERE id = ?").bind(new Date().toISOString(), b.id).run();
    return { problem: `${dayInWords(date)} at ${time} has just been taken.`, taken: true };
  }

  await saveReferral(env, b);
  await noteClient(env, b);
  return { booking: b };
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// A booking made in the chat or by staff: HELD (not booked) until it's paid; the customer is
// emailed a link to pay the deposit. `notify: false` (staff chose not to email the client): held
// all the same, with no email; staff mark it paid when the money comes in.
export async function bookAndAskForDeposit(env, args, { notify = true } = {}) {
  const made = await createBooking(env, { ...args, status: "hold" });
  if (made.problem) return made;
  const b = made.booking;
  if (notify) await sendBookingEmail(env, "payment-request", b, { purpose: "deposit" });
  await tellStaff(env, b, `Held, not paid: ${fullName(b)}`, [
    `Made ${args.source === "staff" ? "by staff" : "by NovaBot in the chat"}. NOT BOOKED until the deposit is paid${notify ? " (pay link emailed)" : " (client not emailed)"}.`,
  ]);
  return made;
}

// A held booking whose deposit (or full price) is now in: it's booked. Moves into the studio's
// calendar, the customer gets "You're booked in", staff hear. -> the booking now, or null if it
// isn't held or isn't paid enough yet.
async function confirmIfPaid(env, b, howLine) {
  if (b.status !== "hold") return null;
  const { net } = moneyState(b);
  if (net <= 0 || net < Math.min(b.deposit_pence, b.price_pence)) return null;
  const now = new Date().toISOString();
  const { meta } = await env.DB.prepare("UPDATE bookings SET status = 'booked', hold_until = NULL, updated_at = ? WHERE id = ? AND status = 'hold'").bind(now, b.id).run();
  if (!meta.changes) return null;
  const booked = await getBooking(env, b.id);
  await syncEvent(env, booked).catch((err) => console.log("Couldn't move the booking into the studio's calendar:", err));
  await touched(env);
  await noteClient(env, booked);
  await sendBookingEmail(env, "confirmation", booked);
  await tellStaff(env, booked, `New booking: ${fullName(booked)}`, [howLine]);
  return booked;
}

// ===== CHECKOUT (website) =====

// Start paying: a Stripe checkout for a booking's deposit or balance (or what's left of it).
// Returns { url } or { problem }.
export async function startCheckout(env, b, purpose = "auto", { hold = false } = {}) {
  const { depositDue, balanceDue } = moneyState(b);
  if (purpose === "auto") purpose = depositDue > 0 ? "deposit" : "balance";
  const amount = purpose === "deposit" ? depositDue : balanceDue;
  if (amount <= 0) return { problem: "Nothing to pay: this booking is already paid." };
  // Never a real checkout for a test booking (no real money, ever)
  if (b.test) return { problem: "This is a TEST booking, so it can't be paid for. Test payments are made in Portal → Admin → Test booking." };
  if (!stripeReady(env)) return { problem: "Online payment isn't set up yet. Please contact the studio." };
  const back = manageLink(env, b);
  if (stripeOffline(env)) {
    // Sandbox: a local stand-in for Stripe's page (book-page.js)
    return { url: `${publicUrl(env)}/book/sandbox-pay?token=${encodeURIComponent(b.token)}&for=${purpose}&amount=${amount}` };
  }
  const session = await createCheckout(env, {
    booking: b,
    amountPence: amount,
    purpose,
    successUrl: `${back}?paid=1`,
    cancelUrl: hold ? `${publicUrl(env)}/book/cancelled?token=${encodeURIComponent(b.token)}` : back,
    expiresInMinutes: hold ? CHECKOUT_HOLD_MINUTES : 23 * 60,
  });
  await env.DB.prepare("UPDATE bookings SET checkout_id = ? WHERE id = ?").bind(session.id, b.id).run();
  return { url: session.url };
}

// Stripe (or the sandbox stand-in) says a payment went through
export async function paymentReceived(env, { bookingId, amountPence, stripeId, purpose }) {
  let b = await getBooking(env, bookingId);
  if (!b) {
    console.log(`Payment ${stripeId} for unknown booking ${bookingId}`);
    return;
  }
  // Each Stripe payment counts once, however many times Stripe tells us
  const inserted = await env.DB.prepare(
    "INSERT INTO payments (booking_id, kind, amount_pence, stripe_id, note, created_at) VALUES (?, 'payment', ?, ?, ?, ?) ON CONFLICT (stripe_id) DO NOTHING"
  )
    .bind(b.id, amountPence, stripeId, purpose || null, new Date().toISOString())
    .run();
  if (!inserted.meta.changes) return;
  const now = new Date().toISOString();
  await env.DB.prepare("UPDATE bookings SET paid_pence = paid_pence + ?, updated_at = ? WHERE id = ?").bind(amountPence, now, b.id).run();
  b = await getBooking(env, b.id);

  if (b.status === "hold") {
    // The deposit's in: it's booked
    const where = b.source === "website" ? "on the website" : b.source === "staff" ? "by staff" : "in the chat";
    const what = moneyState(b).balanceDue > 0 ? "deposit" : "full price";
    if (await confirmIfPaid(env, b, `Made ${where}; ${money(amountPence)} ${what} paid online, so it's booked now.`)) return;
    // (Less than the deposit: still held)
    await syncEvent(env, b).catch((err) => console.log("Couldn't update the calendar event:", err));
    await sendBookingEmail(env, "receipt", b, { amount: amountPence });
    await tellStaff(env, b, `Part payment, still held: ${fullName(b)}`, [`${money(amountPence)} paid online; not booked until the whole deposit is paid.`]);
    return;
  }
  if (b.status === "cancelled" || b.status === "expired") {
    // Paid for a booking that no longer exists (e.g. the hold ran out): give it back
    try {
      await refundBooking(env, b, amountPence, "Paid after the booking was let go");
    } catch (err) {
      console.log("Couldn't refund a late payment:", err);
    }
    await tellStaff(env, b, `Payment for a ${b.status} booking: ${fullName(b)}`, [`${money(amountPence)} came in after it was ${b.status}; a refund has been asked for. Please check Stripe.`]);
    return;
  }
  await syncEvent(env, b).catch((err) => console.log("Couldn't update the calendar event:", err));
  await sendBookingEmail(env, "receipt", b, { amount: amountPence });
  await tellStaff(env, b, `Payment received: ${fullName(b)}`, [`${money(amountPence)} paid online.`]);
}

// A checkout page closed without paying: let a held time go
export async function checkoutExpired(env, { bookingId, checkoutId }) {
  const b = await getBooking(env, bookingId);
  // (Only the website's own checkout hold: a chat or staff hold keeps its time until it runs out)
  if (b && b.status === "hold" && b.source === "website" && b.paid_pence === 0 && (!checkoutId || b.checkout_id === checkoutId)) await releaseHold(env, b);
}

// `notify`: email the customer that the held time was let go (the user, 22 Nov 2026: "yes please").
// Not when they gave up themselves (closed the checkout with Cancel) or it never got to checkout.
export async function releaseHold(env, b, { notify = true } = {}) {
  const { meta } = await env.DB.prepare("UPDATE bookings SET status = 'expired', updated_at = ? WHERE id = ? AND status = 'hold'").bind(new Date().toISOString(), b.id).run();
  // Still seen in the calendar, greyed out and free ("DIDN'T PAY"); a test booking's just goes
  const after = meta.changes ? await getBooking(env, b.id) : null;
  if (after && !after.test) await syncEvent(env, after).catch((err) => console.log("Couldn't mark a let-go hold in the calendar:", err));
  else if (after) await deleteBookingEvent(env, after).catch((err) => console.log("Couldn't remove a hold from the calendar:", err));
  await touched(env);
  if (after && notify && !after.test) await sendBookingEmail(env, "released", after);
}

// Once: bookings made before the rule (booked, but the deposit never paid, session still to come)
// go back to HELD, into the held calendar, until staff decide (no expiry, no email to the client).
// The user, 22 Nov 2026: "Mehmet should not be on the calendar because he didn't make a deposit
// or pay; he must be in a held area."
export async function holdUnpaidBookings(env, now = Date.now()) {
  const done = await env.DB.prepare("SELECT value FROM settings WHERE key = 'unpaid_held_v1'").first("value").catch(() => null);
  if (done) return [];
  const { results } = await env.DB.prepare(
    "SELECT * FROM bookings WHERE status = 'booked' AND test = 0 AND ends_at > ? AND paid_pence - refunded_pence < MIN(deposit_pence, price_pence) ORDER BY starts_at"
  )
    .bind(new Date(now).toISOString())
    .all();
  const held = [];
  for (const b of results) {
    const { meta } = await env.DB.prepare("UPDATE bookings SET status = 'hold', hold_until = NULL, updated_at = ? WHERE id = ? AND status = 'booked'").bind(new Date(now).toISOString(), b.id).run();
    if (!meta.changes) continue;
    const after = await getBooking(env, b.id);
    try {
      await syncEvent(env, after);
    } catch (err) {
      console.log(`Couldn't move booking #${b.id} into the held calendar:`, err?.message);
    }
    await noteClient(env, after);
    await tellStaff(env, after, `Moved to HELD (not paid): ${fullName(after)}`, ["Booked before the deposit rule, but nothing paid: it's held now, not booked, until the deposit is paid or staff mark it paid. The client wasn't emailed."]);
    held.push(b.id);
  }
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('unpaid_held_v1', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value")
    .bind(JSON.stringify({ at: new Date(now).toISOString(), held }))
    .run();
  if (held.length) await touched(env);
  return held;
}

// Every minute: holds whose time has run out are let go (and, once, older unpaid bookings held)
export async function expireHolds(env, now = Date.now()) {
  await holdUnpaidBookings(env, now).catch((err) => console.log("Couldn't hold the unpaid bookings:", err?.message));
  const { results } = await env.DB.prepare("SELECT * FROM bookings WHERE status = 'hold' AND hold_until < ? LIMIT 20")
    .bind(new Date(now).toISOString())
    .all();
  for (const b of results) {
    await expireCheckout(env, b.checkout_id);
    // Paid in the last moment? (The webhook may still be on its way.)
    const fresh = await getBooking(env, b.id);
    if (fresh.status === "hold" && fresh.paid_pence === 0) await releaseHold(env, fresh);
  }
}

// Every minute: the day-before reminders
export async function sendReminders(env, now = Date.now()) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM bookings WHERE status = 'booked' AND test = 0 AND reminded_at IS NULL AND starts_at > ? AND starts_at <= ? LIMIT 20"
  )
    .bind(new Date(now).toISOString(), new Date(now + REMINDER_HOURS * 3_600_000).toISOString())
    .all();
  for (const b of results) {
    // Booked less than a day ahead: the confirmation was the reminder
    const fresh = Date.parse(b.starts_at) - Date.parse(b.created_at) < REMINDER_HOURS * 3_600_000;
    await env.DB.prepare("UPDATE bookings SET reminded_at = ? WHERE id = ?").bind(new Date(now).toISOString(), b.id).run();
    if (!fresh) await sendBookingEmail(env, "reminder", b);
  }
}

// ===== CHANGING A BOOKING =====

const hoursUntil = (b, now = Date.now()) => (Date.parse(b.starts_at) - now) / 3_600_000;

// What a cancellation gives back under the studio's policy: everything paid with
// enough notice; without it, the deposit is kept and anything above it is returned.
export function policyRefund(b, now = Date.now()) {
  const { net } = moneyState(b);
  if (net <= 0) return 0;
  return hoursUntil(b, now) >= CANCEL_NOTICE_HOURS ? net : Math.max(0, net - b.deposit_pence);
}

// Cancel. `refundPence`: what to give back (null = the policy amount, refunded
// only when `refundNow`). Returns { ok, message } for staff or the customer.
export async function cancelBooking(env, b, { by, notify = true, note = "", refundPence = null, refundNow = by === "staff" }) {
  if (b.status === "cancelled") return { ok: false, message: "That booking is already cancelled." };
  const amount = refundPence ?? policyRefund(b);
  const now = new Date().toISOString();
  await env.DB.prepare("UPDATE bookings SET status = 'cancelled', cancelled_at = ?, cancel_reason = ?, updated_at = ?, hold_until = NULL WHERE id = ?")
    .bind(now, `${by}${note ? ": " + note : ""}`.slice(0, 500), now, b.id)
    .run();
  let cancelled = await getBooking(env, b.id);
  // Still seen in the calendar, greyed out and free ("CANCELLED"); a test booking's just goes
  if (cancelled.test) await deleteBookingEvent(env, b).catch((err) => console.log("Couldn't remove the cancelled booking from the calendar:", err));
  else await syncEvent(env, cancelled).catch((err) => console.log("Couldn't mark the cancelled booking in the calendar:", err));
  await touched(env);
  await markReferralCancelled(env, b.id);
  await noteClient(env, cancelled);

  // The money
  let moneyLine = "";
  let staffLine = "";
  if (amount > 0 && refundNow) {
    try {
      await refundBooking(env, cancelled, amount, `Cancelled by ${by}`);
      cancelled = await getBooking(env, b.id);
      if (!cancelled.test) await syncEvent(env, cancelled).catch(() => {});
      moneyLine = `${money(amount)} is being refunded to your card. It usually shows within 5 to 10 working days.`;
      staffLine = `${money(amount)} refunded.`;
    } catch (err) {
      moneyLine = `Your refund of ${money(amount)} will be sorted by the team.`;
      staffLine = `Couldn't refund ${money(amount)} automatically (${err.message}). Please refund it in Stripe.`;
    }
  } else if (amount > 0) {
    moneyLine = `Your refund of ${money(amount)} will be processed by the team shortly.`;
    staffLine = `Refund due: ${money(amount)}. Ask NovaBot in Portal to "refund booking ${b.id}".`;
  } else if (moneyState(b).net > 0) {
    moneyLine = `As it was cancelled with less than ${CANCEL_NOTICE_HOURS} hours' notice, the deposit is non-refundable.`;
    staffLine = `Within ${CANCEL_NOTICE_HOURS} hours: deposit kept.`;
  }

  if (notify) await sendBookingEmail(env, "cancelled", cancelled, { note, money: moneyLine });
  await tellStaff(env, cancelled, `Booking cancelled: ${fullName(b)}`, [`Cancelled by ${by === "customer" ? "the customer" : "staff"}.`, staffLine].filter(Boolean));
  return { ok: true, message: [`Cancelled: ${describe(b)}.`, staffLine, notify ? "The client has been emailed." : "The client wasn't emailed."].filter(Boolean).join(" ") };
}

// Move to a new day and time (UK). Returns { ok, message }.
export async function moveBooking(env, b, { date, time, by, notify = true, ignoreAvailability = false }) {
  // (A held one can be moved by staff too; it stays held)
  if (b.status !== "booked" && b.status !== "hold") return { ok: false, message: `Booking #${b.id} is ${b.status}, so it can't be moved.` };
  const type = { id: b.type_id, name: b.session, duration: b.duration, changeover: b.changeover };
  const slot = await freeSlot(env, { date, time }, ukToday(), { type, ignoreBookingId: b.id });
  if (slot.problem && !(ignoreAvailability && slot.taken)) return { ok: false, taken: Boolean(slot.taken), message: slot.problem };
  const startsAt = slot.startsAt || new Date(ukToMs(date, time)).toISOString();
  const endsAt = new Date(Date.parse(startsAt) + b.duration * 60_000).toISOString();
  const was = when(b);
  await env.DB.prepare("UPDATE bookings SET starts_at = ?, ends_at = ?, reminded_at = NULL, updated_at = ? WHERE id = ?")
    .bind(startsAt, endsAt, new Date().toISOString(), b.id)
    .run();
  const moved = await getBooking(env, b.id);
  try {
    await syncEvent(env, moved);
  } catch (err) {
    // Put it back: the calendar must match
    await env.DB.prepare("UPDATE bookings SET starts_at = ?, ends_at = ?, updated_at = ? WHERE id = ?").bind(b.starts_at, b.ends_at, new Date().toISOString(), b.id).run();
    return { ok: false, message: "The studio calendar couldn't be updated just now, so it hasn't moved. Try again in a minute." };
  }
  await touched(env);
  await env.DB.prepare("UPDATE appointments SET starts_at = ?, updated_at = ? WHERE id = ?").bind(startsAt, new Date().toISOString(), b.id).run();
  await noteClient(env, moved);
  if (notify) await sendBookingEmail(env, "moved", moved, { was });
  await tellStaff(env, moved, `Booking moved: ${fullName(b)}`, [`Moved by ${by === "customer" ? "the customer" : "staff"}. Was: ${was}`]);
  return { ok: true, message: `Moved: ${fullName(b)}'s ${b.session} is now ${when(moved)}.${notify ? " The client has been emailed." : ""}` };
}

// Change contact details or notes
export async function updateDetails(env, b, changes) {
  const columns = { firstName: "first_name", lastName: "last_name", email: "email", phone: "phone", notes: "notes" };
  const sets = Object.keys(changes).filter((k) => columns[k]);
  if (!sets.length) return b;
  await env.DB.prepare(`UPDATE bookings SET ${sets.map((k) => `${columns[k]} = ?`).join(", ")}, updated_at = ? WHERE id = ?`)
    .bind(...sets.map((k) => changes[k]), new Date().toISOString(), b.id)
    .run();
  const updated = await getBooking(env, b.id);
  await syncEvent(env, updated).catch((err) => console.log("Couldn't update the calendar event:", err));
  await noteClient(env, updated);
  return updated;
}

// Change the session type and/or price, and/or mark paid (cash, bank transfer…) or unpaid
export async function changeExtras(env, b, { typeId = null, pricePence = null, paid = null }) {
  const lines = [];
  const now = new Date().toISOString();
  if (typeId) {
    const type = getType(typeId);
    if (!type) throw new Error("No such session type");
    const endsAt = new Date(Date.parse(b.starts_at) + type.duration * 60_000).toISOString();
    const newPrice = pricePence ?? pence(type.price);
    await env.DB.prepare("UPDATE bookings SET type_id = ?, session = ?, duration = ?, changeover = ?, ends_at = ?, price_pence = ?, deposit_pence = ?, updated_at = ? WHERE id = ?")
      .bind(type.id, type.name, type.duration, type.changeover || 0, endsAt, newPrice, depositFor(newPrice), now, b.id)
      .run();
    lines.push(`Session: ${type.name}`, `Price: ${money(newPrice)}`);
  } else if (pricePence !== null) {
    await env.DB.prepare("UPDATE bookings SET price_pence = ?, deposit_pence = ?, updated_at = ? WHERE id = ?").bind(pricePence, depositFor(pricePence), now, b.id).run();
    lines.push(`Price: ${money(pricePence)}`);
  }
  let updated = await getBooking(env, b.id);
  if (paid !== null) {
    const { net } = moneyState(updated);
    const difference = paid ? updated.price_pence - net : -net;
    if (difference !== 0) {
      await env.DB.prepare("INSERT INTO payments (booking_id, kind, amount_pence, note, created_at) VALUES (?, 'manual', ?, ?, ?)")
        .bind(b.id, difference, paid ? "Marked paid by staff" : "Marked unpaid by staff", now)
        .run();
      await env.DB.prepare("UPDATE bookings SET paid_pence = paid_pence + ?, updated_at = ? WHERE id = ?").bind(difference, now, b.id).run();
    }
    lines.push(paid ? "Marked paid in full" : "Marked not paid");
    updated = await getBooking(env, b.id);
    // Held and now paid: it's booked (into the studio's calendar, "You're booked in" to the client)
    if (paid) {
      const booked = await confirmIfPaid(env, updated, "Marked paid by staff, so it's booked now.");
      if (booked) {
        lines.push("It was held (not paid): it's booked now, in the studio's calendar, and the client has been emailed.");
        return { booking: booked, lines };
      }
    }
  }
  await syncEvent(env, updated).catch((err) => console.log("Couldn't update the calendar event:", err));
  await touched(env);
  await noteClient(env, updated);
  return { booking: updated, lines };
}

// Refund up to `amountPence` across the booking's Stripe payments, newest first
export async function refundBooking(env, b, amountPence, reason) {
  const { results } = await env.DB.prepare("SELECT stripe_id, amount_pence FROM payments WHERE booking_id = ? AND kind = 'payment' ORDER BY id DESC").bind(b.id).all();
  const refunded = await env.DB.prepare("SELECT COALESCE(SUM(amount_pence), 0) AS total FROM payments WHERE booking_id = ? AND kind = 'refund'").bind(b.id).first("total");
  let left = amountPence;
  let alreadyBack = refunded;
  const done = [];
  for (const p of results) {
    if (left <= 0) break;
    // Older refunds come off the newest payments first, as Stripe saw them
    const room = Math.max(0, p.amount_pence - alreadyBack);
    alreadyBack = Math.max(0, alreadyBack - p.amount_pence);
    const take = Math.min(room, left);
    if (take <= 0) continue;
    // A test booking's "refund" never reaches Stripe (its payment was never real)
    const id = b.test ? `test_refund_${crypto.randomUUID()}` : stripeOffline(env) || String(p.stripe_id).startsWith("sandbox_") ? `sandbox_refund_${crypto.randomUUID()}` : await refund(env, { paymentIntent: p.stripe_id, amountPence: take, bookingId: b.id, reason });
    await env.DB.prepare("INSERT INTO payments (booking_id, kind, amount_pence, stripe_id, note, created_at) VALUES (?, 'refund', ?, ?, ?, ?)")
      .bind(b.id, take, id, String(reason || "").slice(0, 200), new Date().toISOString())
      .run();
    await env.DB.prepare("UPDATE bookings SET refunded_pence = refunded_pence + ?, updated_at = ? WHERE id = ?").bind(take, new Date().toISOString(), b.id).run();
    left -= take;
    done.push(id);
  }
  if (left > 0) throw new Error(`only ${money(amountPence - left)} could be refunded online (the rest wasn't paid through Stripe)`);
  return done;
}

// Email a payment link (deposit or balance)
export async function requestPayment(env, b, purpose) {
  return sendBookingEmail(env, "payment-request", b, { purpose });
}

// ===== CUSTOMERS CHANGING THEIR OWN BOOKING =====

export function customerCanMove(b, now = Date.now()) {
  return b.status === "booked" && hoursUntil(b, now) >= CUSTOMER_MOVE_HOURS;
}

export async function customerCancel(env, b) {
  if (b.status !== "booked") return { ok: false, message: "This booking can't be cancelled online." };
  if (hoursUntil(b) <= 0) return { ok: false, message: "This session has already started." };
  return cancelBooking(env, b, { by: "customer", refundNow: CUSTOMER_CANCEL_REFUNDS === "auto" });
}

// ===== REFERRALS (the referral report on /admin) =====

async function saveReferral(env, b) {
  // Test bookings stay out of the referral report and its counts
  if (b.test) return;
  try {
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO appointments (id, first_name, last_name, email, phone, appointment_type, starts_at, status, booked_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?) ON CONFLICT (id) DO NOTHING`
    )
      .bind(b.id, b.first_name, b.last_name, b.email, b.phone, b.session, b.starts_at, now, now)
      .run();
    if (!b.referral_code) return;
    const code = String(b.referral_code).toUpperCase().replace(/\s+/g, "");
    const active = await env.DB.prepare("SELECT code, referrer FROM referral_codes WHERE code = ? AND active = 1").bind(code).first();
    await env.DB.prepare(
      "UPDATE appointments SET referral_answer = 'yes', referral_code = ?, referrer_name = ?, invalid_code = ?, referral_source = 'booking form', referral_at = ? WHERE id = ?"
    )
      .bind(active ? active.code : null, active ? active.referrer : null, active ? null : code.slice(0, 64), now, b.id)
      .run();
  } catch (err) {
    console.log("Couldn't save the referral:", err);
  }
}

async function markReferralCancelled(env, id) {
  await env.DB.prepare("UPDATE appointments SET status = 'canceled', updated_at = ? WHERE id = ?").bind(new Date().toISOString(), id).run().catch(() => {});
}

// ===== FOR STUDIO =====

// Bookings in a time range (the Calendar tab, staff questions), soonest first.
// `tests: false` leaves test bookings out (anything that counts or reports).
export async function bookingsBetween(env, fromIso, untilIso, statuses = ["booked"], { tests = true } = {}) {
  const { results } = await env.DB.prepare(
    `SELECT * FROM bookings WHERE status IN (${statuses.map(() => "?").join(", ")})${tests ? "" : " AND test = 0"} AND starts_at < ? AND ends_at > ? ORDER BY starts_at LIMIT 1000`
  )
    .bind(...statuses, untilIso, fromIso)
    .all();
  return results;
}
