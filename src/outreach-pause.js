// Outreach's emergency switch: "Pause all" / "Run all" (Nova Phone → Outreach, Portal → Social; an admin only)
//
// settings.outreach_paused = "1" while paused, "0" (or no row) while running. The key and its values never
// change: the separate email engine on the server (/root/outreach/auto) reads this same row every 5 minutes
// and stops sending while it's "1".
//
// While paused, Nova Bot sends and posts nothing from Outreach: no campaign batches (src/campaigns.js), no
// funnel emails (src/funnel.js), no one-to-one emails or comment replies (their Approve says to tap Run all
// first), no social posts and no automatic approvals (src/social.js). Nothing is lost: what's due goes out
// after Run all, and what's waiting keeps waiting.

import { readSetting, writeSetting } from "./google/common.js";

export const PAUSE_KEY = "outreach_paused";
const BY_KEY = "outreach_paused_by";
const AT_KEY = "outreach_paused_at";
export const PAUSED_WORDS = "Everything in Outreach is paused. Tap Run all in Outreach first.";

export async function outreachPaused(env) {
  return (await readSetting(env, PAUSE_KEY)) === "1";
}

// { paused, by, at }: who last pressed Pause all or Run all, and when
export async function pauseState(env) {
  const [value, by, at] = await Promise.all([readSetting(env, PAUSE_KEY), readSetting(env, BY_KEY), readSetting(env, AT_KEY)]);
  return { paused: value === "1", by: by || null, at: at || null };
}

export async function setPaused(env, me, paused) {
  const now = new Date().toISOString();
  await env.DB.batch([writeSetting(env, PAUSE_KEY, paused ? "1" : "0"), writeSetting(env, BY_KEY, String(me?.display_name || "An admin").slice(0, 80)), writeSetting(env, AT_KEY, now)]);
  console.log(`Outreach ${paused ? "paused" : "running again"} (by ${me?.id || "?"})`);
  return pauseState(env);
}
