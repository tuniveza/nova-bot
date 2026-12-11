// The studio's contract templates (src/contracts.js; Nova Phone → Contracts → New).
//
// Each one is plain English under the law of England and Wales, and is a starting point: the
// studio reads it, changes it (by hand or by asking Agent) and takes advice where it matters.
// {{key}} marks a field (FIELDS below); {{fee}}, {{deposit}} and {{payment_terms}} come from the
// contract's pricing. A field left empty shows as [its name] so it's plain what's missing.

// Every field a template may use, and what it's called on screen
export const FIELDS = {
  party_a_name: "The studio",
  party_a_email: "The studio's email",
  party_b_name: "The client",
  party_b_email: "The client's email",
  party_b_address: "The client's address",
  project: "The project",
  start_date: "Start date",
  end_date: "End date",
  location: "Where",
  hours: "Hours booked",
  deliverables: "What's delivered",
  revisions: "Revisions included",
  royalty: "Royalty or points",
  credit: "Credit",
  instrument: "Instrument or role",
  purpose: "What it's shared for",
  term_months: "How long it lasts (months)",
  governing_law: "Law",
};
// (filled from the pricing, never typed: set_field can't change these)
export const PRICED = ["fee", "deposit", "payment_terms"];

const SIGN_OFF = { id: "whole", heading: "The whole agreement", body: "This agreement is everything {{party_a_name}} and {{party_b_name}} have agreed about the project. A change only counts if it's written down and both sides agree to it. If a court finds one part can't be enforced, the rest still stands. This agreement is governed by the law of {{governing_law}}, and its courts decide any dispute." };
const PAY = { id: "fee", heading: "Fee and payment", body: "{{party_b_name}} pays {{party_a_name}} {{fee}}. A deposit of {{deposit}} is due when this agreement is signed and secures the booking; it isn't refundable unless {{party_a_name}} cancels. The rest is due on {{payment_terms}}. Payment is by the invoice {{party_a_name}} sends." };

export const TEMPLATES = [
  {
    id: "recording",
    name: "Recording session agreement",
    say: "Booking studio time: hours, what's recorded, who owns it",
    title: "Recording session agreement",
    clauses: [
      { id: "parties", heading: "Who this is between", body: "This agreement is between {{party_a_name}} (the studio) and {{party_b_name}} of {{party_b_address}} (the client), for the project {{project}}." },
      { id: "sessions", heading: "The sessions", body: "The studio provides its rooms, equipment and an engineer at {{location}} for {{hours}}, starting on {{start_date}}. Time is counted from the booked start, including set-up." },
      PAY,
      { id: "cancel", heading: "Moving or cancelling", body: "The client may move a session once, free, with at least 48 hours' notice. With less notice, the session's time is charged in full. If the studio has to cancel, it offers a new time or refunds what was paid for that session." },
      { id: "ownership", heading: "Who owns the recordings", body: "Once everything is paid, the client owns the recordings made in the sessions and may release them as they choose. Until then, the studio keeps the files and need not hand them over." },
      { id: "files", heading: "Files and backups", body: "The studio keeps a copy of the session files for 90 days after the last session. The client should keep their own copies; after 90 days the studio may delete them." },
      { id: "care", heading: "Looking after the studio", body: "The client is responsible for damage they or their guests cause to the studio or its equipment, other than normal wear." },
      { id: "liability", heading: "Limits", body: "Neither side is liable for losses they couldn't reasonably foresee. The studio's total liability is limited to the fee. Nothing here limits liability for death, personal injury or fraud." },
      SIGN_OFF,
    ],
  },
  {
    id: "mixing",
    name: "Mixing and mastering agreement",
    say: "Mixing or mastering tracks: what's delivered, revisions, deadlines",
    title: "Mixing and mastering agreement",
    clauses: [
      { id: "parties", heading: "Who this is between", body: "This agreement is between {{party_a_name}} (the studio) and {{party_b_name}} of {{party_b_address}} (the client), for the project {{project}}." },
      { id: "work", heading: "The work", body: "The studio mixes and/or masters the tracks the client supplies and delivers {{deliverables}}. Work starts on {{start_date}} once the client's files and the deposit have arrived, and is delivered by {{end_date}}." },
      { id: "revisions", heading: "Revisions", body: "{{revisions}} rounds of revisions are included, asked for within 14 days of each delivery. More revisions, or changes to the client's files after work starts, are charged at the studio's usual rate." },
      PAY,
      { id: "ownership", heading: "Who owns what", body: "The client keeps every right in their songs and recordings. Once everything is paid, the client owns the mixes and masters. The studio may play short extracts to show its work only with the client's permission." },
      { id: "credit", heading: "Credit", body: "Where credits are given, the studio is credited as: {{credit}}." },
      { id: "liability", heading: "Limits", body: "Neither side is liable for losses they couldn't reasonably foresee. The studio's total liability is limited to the fee. Nothing here limits liability for death, personal injury or fraud." },
      SIGN_OFF,
    ],
  },
  {
    id: "producer",
    name: "Producer agreement",
    say: "Producing a record: fee, points, credit, delivery",
    title: "Producer agreement",
    clauses: [
      { id: "parties", heading: "Who this is between", body: "This agreement is between {{party_a_name}} (the producer) and {{party_b_name}} of {{party_b_address}} (the artist), for the project {{project}}." },
      { id: "work", heading: "The work", body: "The producer produces the project, from {{start_date}}, and delivers {{deliverables}} by {{end_date}}." },
      PAY,
      { id: "royalty", heading: "Royalty", body: "As well as the fee, the producer is paid {{royalty}} from the recordings' income, accounted twice a year with a statement, from the first income after the fee is recouped." },
      { id: "ownership", heading: "Who owns what", body: "Once the fee is paid, the artist owns the master recordings. The producer keeps the rights in anything they wrote, which is shared as the writers agree in a separate split sheet." },
      { id: "credit", heading: "Credit", body: "On every release and listing that gives credits, the producer is credited as: {{credit}}." },
      { id: "liability", heading: "Limits", body: "Neither side is liable for losses they couldn't reasonably foresee. Nothing here limits liability for death, personal injury or fraud." },
      SIGN_OFF,
    ],
  },
  {
    id: "session",
    name: "Session musician agreement",
    say: "Hiring a musician or singer: the fee and the rights in their performance",
    title: "Session musician agreement",
    clauses: [
      { id: "parties", heading: "Who this is between", body: "This agreement is between {{party_a_name}} (the studio) and {{party_b_name}} of {{party_b_address}} (the musician), for the project {{project}}." },
      { id: "work", heading: "The session", body: "The musician performs {{instrument}} at {{location}} on {{start_date}}, for {{hours}}." },
      { id: "fee", heading: "Fee and payment", body: "The studio pays the musician {{fee}} for the session, due on {{payment_terms}}. This is the whole payment for the session and the rights below." },
      { id: "rights", heading: "Rights in the performance", body: "The musician gives the studio, and whoever it releases the recordings with, every consent needed under the Copyright, Designs and Patents Act 1988 to record, use and release their performance in any form, worldwide, for the full term of those rights. The musician keeps their right to equitable remuneration from broadcast and public performance." },
      { id: "credit", heading: "Credit", body: "Where credits are given, the musician is credited as: {{credit}}." },
      { id: "liability", heading: "Limits", body: "Neither side is liable for losses they couldn't reasonably foresee. Nothing here limits liability for death, personal injury or fraud." },
      SIGN_OFF,
    ],
  },
  {
    id: "nda",
    name: "Non-disclosure agreement (NDA)",
    say: "Keeping unreleased music and plans private",
    title: "Non-disclosure agreement",
    clauses: [
      { id: "parties", heading: "Who this is between", body: "This agreement is between {{party_a_name}} and {{party_b_name}} of {{party_b_address}}, who will share private information with each other for {{purpose}}." },
      { id: "what", heading: "What's private", body: "Private information is anything either side shares for that purpose that isn't public: unreleased music, recordings, lyrics, artwork, plans, prices and personal details, however it's shared." },
      { id: "keep", heading: "Keeping it private", body: "Each side uses the other's private information only for {{purpose}}, keeps it safe, and shares it only with people who need it for that purpose and are bound to keep it private too." },
      { id: "not", heading: "What isn't covered", body: "This doesn't cover information that is or becomes public through no fault of the one who received it, that they already had, or that the law or a court requires them to share (with notice to the other side where allowed)." },
      { id: "return", heading: "Giving it back", body: "When asked, or when the purpose ends, each side returns or deletes the other's private information." },
      { id: "term", heading: "How long it lasts", body: "This agreement starts on {{start_date}} and lasts {{term_months}} months; the duty to keep information private lasts for 3 years after it ends." },
      SIGN_OFF,
    ],
  },
  {
    id: "services",
    name: "General services agreement",
    say: "Any other work: what's done, when, for how much",
    title: "Services agreement",
    clauses: [
      { id: "parties", heading: "Who this is between", body: "This agreement is between {{party_a_name}} and {{party_b_name}} of {{party_b_address}} (the client), for {{project}}." },
      { id: "work", heading: "The work", body: "{{party_a_name}} provides {{deliverables}}, from {{start_date}} to {{end_date}}, with reasonable care and skill." },
      PAY,
      { id: "changes", heading: "Changes", body: "Changes to the work are agreed in writing first, with any change to the fee or dates." },
      { id: "ownership", heading: "Who owns what", body: "Once everything is paid, the client owns what's made for them. {{party_a_name}} keeps its own tools, methods and anything it made before this agreement." },
      { id: "ending", heading: "Ending it", body: "Either side may end this agreement with 14 days' written notice. The client pays for the work done up to then." },
      { id: "liability", heading: "Limits", body: "Neither side is liable for losses they couldn't reasonably foresee. Total liability is limited to the fee. Nothing here limits liability for death, personal injury or fraud." },
      SIGN_OFF,
    ],
  },
];

export const templateOf = (id) => TEMPLATES.find((t) => t.id === id) || null;
