import { NextResponse } from "next/server";
import { requireBillingUser, getSubscription, hasAccess, type Plan, type BillingInterval } from "../../../../../lib/billing/entitlements";
import { TRIAL_DAYS, STANDARD_TRIAL_CARD_REQUIRED } from "../../../../../lib/pricing";
import { insertTrialSubscription } from "../../../../../lib/billing/stripe";
import { sendTrialEmail } from "../../../../../lib/billing/trial-email";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const userId = await requireBillingUser();
    const body = await request.json().catch(() => ({}));
    const plan = body?.plan as Plan, interval = body?.interval as BillingInterval;
    if (!["core", "pro"].includes(plan) || !["month", "year"].includes(interval))
      return NextResponse.json({ error: "Invalid plan selection." }, { status: 400 });
    if (body?.termsAccepted !== true)
      return NextResponse.json({ error: "Please accept the Terms of Service to start your trial." }, { status: 400 });
    const existing = await getSubscription(userId);
    if (existing && hasAccess(existing))
      return NextResponse.json({ error: "A subscription already exists." }, { status: 409 });
    if (existing) return NextResponse.json({ error: "Your free trial has already been used — choose a plan to continue." }, { status: 409 });

    const now = new Date(), trialEndsAt = new Date(now.getTime() + TRIAL_DAYS * 86400000).toISOString();
    const trial = {
      user_id: userId, stripe_customer_id: null, stripe_subscription_id: null,
      plan, interval, status: "trialing", trial_ends_at: trialEndsAt,
      current_period_end: trialEndsAt, cancel_at_period_end: false, is_comp: false,
      promo_code: null, trial_card_required: STANDARD_TRIAL_CARD_REQUIRED, terms_accepted_at: now.toISOString(),
      created_at: now.toISOString(), trial_email_day0_sent_at: null,
      trial_email_day2_sent_at: null, trial_email_day5_sent_at: null, trial_email_day7_sent_at: null,
    };
    if (!await insertTrialSubscription(trial))
      return NextResponse.json({ error: "A subscription already exists." }, { status: 409 });
    try {
      const saved = await getSubscription(userId);
      if (saved && !saved.trial_email_day0_sent_at) await sendTrialEmail(saved, 0);
    } catch (error) {
      console.error("[Billing] trial welcome email", error);
    }
    return NextResponse.json({ ok: true, trialEndsAt });
  } catch (error) {
    console.error("[Billing] trial start", error);
    return NextResponse.json({ error: "Unable to start trial." }, { status: 500 });
  }
}
