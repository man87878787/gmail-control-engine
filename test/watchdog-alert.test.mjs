import test from "node:test";
import assert from "node:assert/strict";
import {buildSelfAlert,submitSelfAlert,makeLoopbackRequest} from "../src/watchdog-alert.mjs";
const event={eventId:"12345678-1234-1234-1234-123456789012",observedAt:"2026-11-26T15:00:00.000Z",newCount:1,returnCount:1,activeCount:3};
const now=Date.parse(event.observedAt);
const profile={alias:"personal",email:"owner@example.invalid",authorized:true,canRun:true};
function fixture(overrides={}) {
 const calls=[];
 const request=async(route,options)=>{
  calls.push({route,options});
  if(route.endsWith("/status"))return {ok:true,paused:false,accounts:[profile],...overrides.status};
  if(route.endsWith("/validate"))return {ok:true,valid:1,estimatedRecipientUnits:1,...overrides.validation};
  return {created:true,...overrides.queue};
 };
 return {calls,request};
}
test("dry run never submits job",async()=>{const f=fixture();const r=await submitSelfAlert(event,{account:"personal",request:f.request,now});assert.equal(r.state,"validated_only");assert.equal(f.calls.length,2);});
test("explicit sending queues a single self-recipient",async()=>{const f=fixture();const r=await submitSelfAlert(event,{account:"personal",send:true,request:f.request,now});assert.equal(r.state,"queued");assert.deepEqual(f.calls[2].options.body.recipients,[{email:profile.email}]);assert.equal(f.calls[2].options.body.start,true);});
test("replay acknowledgement",async()=>{const f=fixture({queue:{created:false,duplicatePrevented:true}});assert.equal((await submitSelfAlert(event,{account:"personal",send:true,request:f.request,now})).state,"already_queued");});
test("idempotent key",()=>assert.equal(buildSelfAlert(event,profile,now).jobKey,buildSelfAlert(event,profile,now).jobKey));
test("paused engine blocks submission",async()=>{const f=fixture({status:{paused:true}});await assert.rejects(submitSelfAlert(event,{account:"personal",send:true,request:f.request,now}));assert.equal(f.calls.length,1);});
test("invalid validation blocks submission",async()=>{const f=fixture({validation:{estimatedRecipientUnits:2}});await assert.rejects(submitSelfAlert(event,{account:"personal",send:true,request:f.request,now}));assert.equal(f.calls.length,2);});
test("unverified sender rejected",()=>assert.throws(()=>buildSelfAlert(event,{...profile,authorized:false},now)));
for(const bad of [{...event,newCount:0,returnCount:0},{...event,deviceName:"test"},{...event,activeCount:0},{...event,observedAt:"2020-01-01T00:00:00.000Z"},{...event,newCount:true}]){
 test("reject invalid event "+JSON.stringify(bad),()=>assert.throws(()=>buildSelfAlert(bad,profile,now)));
}
test("route allowlist rejects unrelated endpoint",async()=>assert.rejects(makeLoopbackRequest("a".repeat(64),"/api/agent/system",{method:"POST"})));
test("invalid key rejected before request",async()=>assert.rejects(makeLoopbackRequest("bad","/api/agent/status")));
