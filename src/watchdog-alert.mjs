// Aggregate, single-recipient Watchdog adapter. No router access or campaign resume.
export function buildSelfAlert(event, profile, now=Date.now()) {
  if(!event || Object.keys(event).sort().join(",")!=="activeCount,eventId,newCount,observedAt,returnCount") throw Error("Expected aggregate event fields only");
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(event.eventId)) throw Error("Invalid event ID");
  const t=Date.parse(event.observedAt);
  if(typeof event.observedAt!=="string" || !Number.isFinite(t) || new Date(t).toISOString()!==event.observedAt || t>now+30000 || now-t>600000) throw Error("Invalid or stale observation");
  for(const k of ["newCount","returnCount","activeCount"]) if(!Number.isInteger(event[k])||event[k]<0||event[k]>1024) throw Error("Invalid count");
  if(event.newCount+event.returnCount===0 || event.newCount+event.returnCount>event.activeCount) throw Error("No valid arrival");
  if(!profile || !/^[a-z0-9][a-z0-9_-]{1,31}$/.test(profile.alias)||typeof profile.email!=="string" || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(profile.email)||profile.authorized!==true) throw Error("Authorized sender profile required");
  return {jobKey:"watchdog-"+event.eventId.toLowerCase(),name:"Watchdog arrival alert",account:profile.alias,mode:"send",start:false,ratePerMinute:1,subject:"Watchdog: network arrival observed",body:["Observation: "+event.observedAt,"New addresses: "+event.newCount,"Returning addresses: "+event.returnCount,"Active addresses: "+event.activeCount,"Address observations are not proof of physical device identity."].join("\n"),recipients:[{email:profile.email}]};
}

export async function submitSelfAlert(event, {account,send=false,request,now=Date.now()}={}) {
  if(typeof request!=="function"||typeof send!=="boolean"||!(/^[a-z0-9][a-z0-9_-]{1,31}$/).test(account||"")) throw Error("Explicit account and transport required");
  const status=await request("/api/agent/status");
  if(status?.ok!==true||!Array.isArray(status.accounts)) throw Error("Engine status unavailable");
  const profile=status.accounts.find(a=>a.alias===account);
  const job=buildSelfAlert(event,profile,now);
  if(send && (status.paused!==false||profile.canRun!==true)) throw Error("Engine or profile paused; no job created");
  job.start=send;
  const validation=await request("/api/agent/validate",{method:"POST",body:job});
  if(validation?.ok!==true||validation.valid!==1||validation.estimatedRecipientUnits!==1) throw Error("Alert failed engine validation");
  if(!send) return {state:"validated_only",jobKey:job.jobKey};
  const result=await request("/api/agent/jobs",{method:"POST",body:job});
  if(result?.created!==true && result?.duplicatePrevented!==true) throw Error("Queue response unconfirmed");
  return {state:result.duplicatePrevented?"already_queued":"queued",jobKey:job.jobKey};
}

export async function makeLoopbackRequest(key, route, options={}) {
  if(typeof key!=="string"||!/^[a-f0-9]{64}$/i.test(key)) throw Error("Invalid local engine key");
  if(!["/api/agent/status","/api/agent/validate","/api/agent/jobs"].includes(route)) throw Error("Unsupported route");
  const method=options.method||"GET";
  if(method!==(route.endsWith("/status")?"GET":"POST")) throw Error("Unsupported method");
  const response=await fetch("http://127.0.0.1:4317"+route,{method,headers:{"content-type":"application/json","x-gmail-control-key":key},body:options.body===undefined?undefined:JSON.stringify(options.body),redirect:"error",signal:AbortSignal.timeout(5000)});
  if(!response.ok) throw Error("Engine HTTP "+response.status);
  return response.json();
}
