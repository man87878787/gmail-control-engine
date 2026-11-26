import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { submitSelfAlert, makeLoopbackRequest } from "./watchdog-alert.mjs";

const [account, eventPath, ...flags] = process.argv.slice(2);
try {
  if (!account || !eventPath || flags.some(f => f !== "--send") || flags.length > 1) {
    throw Error("Usage: node src/watchdog-alert-cli.mjs <account-alias> <aggregate-event.json> [--send]");
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const data = process.env.GMAIL_CONTROL_DATA_DIR ? path.resolve(process.env.GMAIL_CONTROL_DATA_DIR) : path.join(root, "data");
  const file = await fs.open(eventPath, "r");
  let event;
  try {
    const buffer = Buffer.alloc(4097);
    const {bytesRead} = await file.read(buffer,0,buffer.length,0);
    if (bytesRead > 4096) throw Error("Event exceeds size limit");
    event = JSON.parse(buffer.subarray(0, bytesRead).toString("utf8").replace(/^\uFEFF/, ""));
  } finally { await file.close(); }
  const key = (await fs.readFile(path.join(data,"agent-key.txt"),"utf8")).trim();
  const result = await submitSelfAlert(event, {account,send:flags.includes("--send"),request:(route,options)=>makeLoopbackRequest(key,route,options)});
  console.log(JSON.stringify(result));
} catch(error) {
  console.error(JSON.stringify({ok:false,error:error.message}));
  process.exitCode=1;
}
