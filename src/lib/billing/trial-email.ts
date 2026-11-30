import { escapeHtml, sendEmail } from "../email";
import type { Subscription } from "./entitlements";
type TrialSubscription = Subscription & { created_at?: string | null };
function config(){const url=process.env.SUPABASE_URL?.replace(/\/$/,""),key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw new Error("Supabase server configuration is missing.");return{url,key}}
async function sb(path:string,init:RequestInit={}){const{url,key}=config();return fetch(url+"/rest/v1/"+path,{...init,headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",...(init.headers||{})},cache:"no-store"})}
async function ownerEmail(userId:string){const{url,key}=config();const r=await fetch(url+"/auth/v1/admin/users/"+encodeURIComponent(userId),{headers:{apikey:key,Authorization:"Bearer "+key},cache:"no-store"});if(!r.ok)throw new Error("Could not resolve trial email recipient.");const u=await r.json();if(!u.email)throw new Error("Trial recipient email is missing.");return u.email as string}
function amount(s:Subscription){return s.interval==="year"?(s.plan==="pro"?"$790/year":"$390/year"):(s.plan==="pro"?"$79/month":"$39/month")}
function chargeDate(s:Subscription){return s.trial_ends_at?new Date(s.trial_ends_at).toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric"}):"the trial end date"}
function appUrl(){return(process.env.NEXT_PUBLIC_APP_URL||process.env.APP_URL||"https://theclearcfo.com").trim().replace(/\/$/,"")}
async function mark(userId:string,column:string){const r=await sb("subscriptions?user_id=eq."+encodeURIComponent(userId),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({[column]:new Date().toISOString(),updated_at:new Date().toISOString()})});if(!r.ok)throw new Error("Could not mark trial email.");}
async function hasBriefing(userId:string){const r=await sb("company_memberships?user_id=eq."+encodeURIComponent(userId)+"&select=company_id");if(!r.ok)return true;const rows=await r.json() as Array<{company_id:string}>;if(rows.length){const ids=rows.map(x=>encodeURIComponent(x.company_id)).join(",");const b=await sb("synced_briefings?company_id=in.("+ids+")&select=company_id&limit=1");if(!b.ok)return true;if((await b.json()).length>0)return true;}const e=await sb("excel_analyses?user_id=eq."+encodeURIComponent(userId)+"&select=user_id&limit=1");if(!e.ok)return true;return (await e.json()).length>0}
function brandedEmail({title,bodyHtml}:{title:string;bodyHtml:string}){
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:24px 12px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0F172A;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td align="center"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;border-collapse:collapse;background:#ffffff;"><tr><td align="center" style="padding:32px 24px 20px;"><img src="https://theclearcfo.com/logo.png" alt="ClearCFO" height="48" style="display:block;height:48px;width:auto;border:0;margin:0 auto 12px;"></td></tr><tr><td style="padding:12px 32px 32px;font-size:16px;line-height:1.6;color:#334155;"><h1 style="font-size:24px;line-height:1.3;font-weight:700;color:#0F172A;margin:0 0 20px;">${escapeHtml(title)}</h1>${bodyHtml}</td></tr><tr><td style="padding:0 32px 28px;"><div style="border-top:1px solid #e2e8f0;padding-top:20px;text-align:center;color:#64748b;font-size:12px;line-height:1.6;">ClearCFO · Financial clarity. Smarter decisions.<div><a href="mailto:support@theclearcfo.com" style="color:#2563EB;text-decoration:none;">support@theclearcfo.com</a></div></div></td></tr></table></td></tr></table></body></html>`;
}
export async function sendTrialEmail(s:TrialSubscription,day:0|2|5|7){
  const to=await ownerEmail(s.user_id),date=chargeDate(s),amt=amount(s),plan=s.plan==="pro"?"Pro":"Core",interval=s.interval==="year"?"annual":"monthly",url=appUrl()+"/customer/briefing";
  const subject=day===0?"Welcome to ClearCFO — let's set up your briefing":day===2?"Your CFO Briefing is one step away":day===5?"Your ClearCFO trial ends in 2 days":"Your ClearCFO trial ends today";
  const trialDays=s.created_at&&s.trial_ends_at?Math.round((Date.parse(s.trial_ends_at)-Date.parse(s.created_at))/86400000):NaN;
 const welcome=Number.isFinite(trialDays)&&trialDays>0?`Your ${trialDays}-day ${plan} trial has started.`:`Your ${plan} trial is ready.`;
 const noCard=s.trial_card_required===false;
 const noCharge=`No card was required and nothing will be charged. When your trial ends on ${date}, access pauses unless you choose a plan and add a card.`;
 const ending=`Your ${plan} trial ends on ${date}. Your briefing access pauses when the trial ends. You can subscribe afterward at ${amt}.`;
 const final=`Your trial ends today, and no card was charged. Open your briefing after the trial ends to subscribe to ${plan} at ${amt} when you're ready.`;
 const text=day===0?`${welcome} ${noCard?noCharge:`You won't be charged until ${date} — cancel anytime before then and you'll pay nothing.`}

Get your first CFO Briefing in a few minutes:
1. Connect QuickBooks for live sync, or
2. Upload a P&L in Excel — no QuickBooks needed.

Open your briefing: ${url}`:day===2?`There's no briefing waiting for you yet because your financial data isn't connected. It takes a few minutes — connect QuickBooks or upload a P&L in Excel:

Open your briefing: ${url}`:day===5&&noCard?ending:day===7&&noCard?final:day===5?`Your ${plan} trial ends on ${date}. After that, your plan continues at ${amt}. Cancel anytime from your Account page — cancel before ${date} and you won't be charged.`:`Your card will be charged ${amt} tomorrow for your ${plan} ${interval} plan. Cancel anytime from your Account page.`;
  const e={url:escapeHtml(url),plan:escapeHtml(plan),date:escapeHtml(date),amount:escapeHtml(amt),interval:escapeHtml(interval)};
  const c='display:inline-block;background:#2563EB;color:#ffffff;padding:14px 28px;border-radius:8px;font-weight:600;text-decoration:none;';
  const button=`<p style="text-align:center;"><a href="${e.url}" style="${c}">Open your briefing</a></p>`;
  const html=day===0?`<p>${escapeHtml(welcome)} ${noCard?escapeHtml(noCharge):`You won't be charged until ${e.date} — cancel anytime before then and you'll pay nothing.`}</p><p>Get your first CFO Briefing in a few minutes:</p><p>1. Connect QuickBooks for live sync, or<br>2. Upload a P&amp;L in Excel — no QuickBooks needed.</p>${button}`:day===2?`<p>There's no briefing waiting for you yet because your financial data isn't connected. It takes a few minutes — connect QuickBooks or upload a P&amp;L in Excel:</p>${button}`:day===5&&noCard?`<p>${escapeHtml(ending)}</p>${button}`:day===7&&noCard?`<p>${escapeHtml(final)}</p>${button}`:day===5?`<p>Your ${e.plan} trial ends on ${e.date}. After that, your plan continues at ${e.amount}. Cancel anytime from your Account page — cancel before ${e.date} and you won't be charged.</p>${button}`:`<p>Your card will be charged ${e.amount} tomorrow for your ${e.plan} ${e.interval} plan. Cancel anytime from your Account page.</p>${button}`;
  const title=day===0?"Welcome to ClearCFO":day===2?"Your CFO Briefing is one step away":day===5?"Your ClearCFO trial ends in 2 days":"Your ClearCFO trial ends today";
  await sendEmail({to,subject,text,html:brandedEmail({title,bodyHtml:html})});
  const column=day===0?"trial_email_day0_sent_at":day===2?"trial_email_day2_sent_at":day===5?"trial_email_day5_sent_at":"trial_email_day7_sent_at";
  await mark(s.user_id,column);
}
export async function dispatchTrialEmails(){
  const r=await sb("subscriptions?status=eq.trialing&select=*");if(!r.ok)throw new Error("Could not read trial subscriptions.");
  const rows=await r.json() as TrialSubscription[];const now=Date.now();
  for(const s of rows){if(!s.trial_ends_at)continue;const end=new Date(s.trial_ends_at).getTime(),start=s.created_at?Date.parse(s.created_at):end-7*86400000,elapsed=(now-start)/86400000,remaining=(end-now)/86400000;
    try{
      if((s.promo_code||s.trial_card_required===false)&&!s.stripe_subscription_id&&end<=now){
        const expired=await sb("subscriptions?user_id=eq."+encodeURIComponent(s.user_id)+"&status=eq.trialing&stripe_subscription_id=is.null&or=(trial_card_required.eq.false,promo_code.not.is.null)&trial_ends_at=lte."+encodeURIComponent(new Date(now).toISOString()),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"canceled",updated_at:new Date(now).toISOString()})});
        if(!expired.ok)throw new Error("Could not expire in-app trial.");
        continue;
      }
      if(elapsed>=0&&!s.trial_email_day0_sent_at)await sendTrialEmail(s,0);
      else if(elapsed>=2&&!s.trial_email_day2_sent_at&&!(await hasBriefing(s.user_id)))await sendTrialEmail(s,2);
      else if(remaining<=2&&remaining>1&&!s.trial_email_day5_sent_at)await sendTrialEmail(s,5);
      else if(remaining<=1&&remaining>-1&&!s.trial_email_day7_sent_at)await sendTrialEmail(s,7);
    }catch(error){console.error("[ClearCFO Trial Email]",s.user_id,error instanceof Error?error.message:"Unknown error")}
  }
}
