import assert from 'node:assert/strict';
import test from 'node:test';
import {emptyState} from '../web/core.js';
import {makeBrief, scenario} from '../web/insights.js';
import {ask, connection} from '../scripts/model.mjs';

const state = emptyState();
state.plan = {opening:120000,allowanceDate:'2027-01-02',caps:{Hostel:50000}};
state.transactions=[{date:'2026-12-30',name:'PRIVATE MERCHANT',amount:15000,category:'Study',kind:'expense'}];
state.bills=[{date:'2027-01-05',name:'PRIVATE BILL',amount:30000}];

test('scenario reserves newly due bills across year boundaries, floors daily paise and preserves debt',()=>{
  assert.deepEqual(scenario(state,'2026-12-30',15000,3),{days:6,reserve:30000,left:60000,daily:10000});
  assert.deepEqual(scenario(state,'2026-12-30',150000,0),{days:3,reserve:0,left:-45000,daily:0});
  assert.equal(scenario(state,'2027-01-02',0,0),null);
});

test('AI brief only includes allowlisted aggregates and selected category detail',()=>{
  const brief=makeBrief(state,'2026-12-30','Test a purchase',false,15000,3);
  assert.match(brief,/Revised daily amount: ₹100/);
  assert.doesNotMatch(brief,/PRIVATE|Study|Hostel|2026-12-30|2027-01-05/);
  const full=makeBrief(state,'2026-12-30','Category spending',true);
  assert.match(full,/Study: ₹150/);assert.match(full,/Hostel: ₹0 against a cap of ₹500/);
  assert.doesNotMatch(full,/PRIVATE/);
});

test('local and hosted models use separate credentials and response formats',async()=>{
 for(const hosted of [true,false]){
   const env={POCKET_AI_MODEL:'example',POCKET_AI_KEY:'test-key',...(hosted?{POCKET_AI_URL:'https://example.org/chat/completions'}:{})};
   const output=await ask('summary',env,async(url,opts)=>{
     assert.equal(new URL(url).hostname,hosted?'example.org':'127.0.0.1');
     assert.equal(opts.headers.Authorization,hosted?'Bearer test-key':undefined);
     assert.deepEqual(JSON.parse(opts.body).messages,[{role:'user',content:'summary'}]);
     return Response.json(hosted?{choices:[{message:{content:'review'}}]}:{message:{content:'review'}});
   });assert.equal(output,'review');
 }
 assert.throws(()=>connection({}),/Set POCKET_AI_MODEL/);
 assert.throws(()=>connection({POCKET_AI_MODEL:'x',POCKET_AI_URL:'http://example.org'}),/HTTPS/);
});
