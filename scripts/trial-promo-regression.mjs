import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import ts from "typescript";
async function load(path, transform=x=>x){
 const source=transform(await readFile(path,"utf8"));
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 return import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
}
const pricing=await load("src/lib/pricing.ts");
assert.equal(pricing.TRIAL_DAYS,14);
const emails=[];
const trial=await load("src/lib/billing/trial-email.ts",s=>s.replace(/import \{ escapeHtml, sendEmail \} from "..\/email";/,'const escapeHtml = x=>x; const sendEmail = async x=>globalThis.__emails.push(x);'));
globalThis.__emails=emails;
process.env.SUPABASE_URL="https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY="test";
const now=Date.now(), day=86400000;
let row;
globalThis.fetch=async (url,init={})=>{
 if(url.includes("/admin/users/"))return Response.json({email:"test@example.invalid"});
 if(init.method==="PATCH")return new Response(null,{status:204});
 if(url.includes("subscriptions?"))return Response.json([row]);
 return Response.json([]);
};
for(const length of [7,14,30]){
 for(const elapsed of [0,2,length-2,length-1]){
  row={user_id:"test",plan:"pro",interval:"month",created_at:new Date(now-elapsed*day).toISOString(),trial_ends_at:new Date(now+(length-elapsed)*day).toISOString(),trial_email_day0_sent_at:elapsed? "sent":null,trial_email_day2_sent_at:elapsed>2?"sent":null};
  emails.length=0;
  await trial.dispatchTrialEmails();
  assert.equal(emails.length,1);
  assert.match(emails[0].subject,elapsed===0?/Welcome/:elapsed===2?/one step away/:elapsed===length-2?/ends in 2 days/:/ends today/);
  if(!elapsed)assert.match(emails[0].text,new RegExp(length+"-day"));
 }
}
row={...row,created_at:null};
emails.length=0;await trial.sendTrialEmail(row,0);assert.match(emails[0].text,/Your Pro trial is ready/);
console.log("Default trial length and legacy/new email schedules passed.");
