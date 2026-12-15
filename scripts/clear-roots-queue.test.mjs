import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {createHash,timingSafeEqual} from "node:crypto";
import vm from "node:vm";
import {test} from "node:test";

const code = stripTypeScriptTypes(readFileSync(new URL("../src/app/api/clear-roots-queue/route.ts", import.meta.url), "utf8"))
  .replace(/^import .*;$/m, "")
  .replace(/export (const|async function)/g, "$1") + "\nObject.assign(exports,{GET,PATCH});";
const secret = "fixture-token-long-enough-for-verification";
const id = "08bc0a18-d382-42d5-8820-94393f6088db";
const version = "2026-12-15T10:00:00Z";
function setup(rows = []) {
  const calls = [], exports = {};
  vm.runInNewContext(code, {
    exports, createHash, timingSafeEqual, Response, URL, URLSearchParams, AbortSignal,
    process: { env: {CLEAR_ROOTS_QUEUE_TOKEN:secret,SUPABASE_URL:"https://db.example.com",SUPABASE_SERVICE_ROLE_KEY:"fixture"} },
    fetch: async (...args) => { calls.push(args); return Response.json(rows); },
  });
  return {...exports,calls};
}
function request(method, body, token = secret) {
  return new Request("https://theclearcfo.com/api/clear-roots-queue", {
    method, headers:{Authorization:"Bearer "+token}, ...(body ? {body:JSON.stringify(body)} : {}),
  });
}
test("unauthorized callers cannot read or mutate leads", async () => {
  const app = setup();
  assert.equal((await app.GET(request("GET",null,"wrong"))).status,401);
  assert.equal((await app.PATCH(request("PATCH",{id},"wrong"))).status,401);
  assert.equal(app.calls.length,0);
});
test("list excludes test inquiries and saves an explicit valid date", async () => {
  const app = setup([{id}]);
  const list = await app.GET(request("GET"));
  assert.equal(list.status,200);
  assert.equal(list.headers.get("Cache-Control"),"private, no-store");
  assert.equal(app.calls[0][0].searchParams.get("is_test"),"eq.false");
  assert.equal((await app.PATCH(request("PATCH",{id,version,status:"follow_up",followUpOn:"2027-02-30"}))).status,400);
  assert.equal((await app.PATCH(request("PATCH",{id,version,status:"follow_up",followUpOn:"2027-01-06"}))).status,200);
  assert.equal(app.calls[1][0].searchParams.get("lead_updated_at"),"eq."+version);
  assert.equal(JSON.parse(app.calls[1][1].body).follow_up_on,"2027-01-06");
});
test("stale edits fail without hiding a conflicting update",async () => {
  const app = setup();
  assert.equal((await app.PATCH(request("PATCH",{id,version,status:"closed"}))).status,409);
});
