import http from "node:http";
import https from "node:https";
import { loadConfig, productionAuthProblem } from "./config/index.js";
import { buildApp } from "./app.js";

// The Horizon + Soroban RPC clients (both axios-based) default to Node's
// global http/https agents, which don't keep connections alive by
// default — every analyze call was paying a fresh TCP+TLS handshake to
// the same two hosts it had already talked to moments earlier. This is
// the single biggest lever on tail latency that isn't touched by
// anything analysis-depth related: measured locally, a cold connection
// took ~2.8s vs ~150-850ms once a connection was warm. Set once, for the
// life of the process, before anything makes its first outbound call.
http.globalAgent = new http.Agent({ keepAlive: true, maxSockets: 50 });
https.globalAgent = new https.Agent({ keepAlive: true, maxSockets: 50 });

const config = loadConfig();

const authProblem = productionAuthProblem(config);
if (authProblem) throw new Error(authProblem);

const app = await buildApp(config);

// Hosts stop a deploy with SIGTERM. Closing the app flushes the API key store,
// so request counters from the last few seconds are not lost on every deploy.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    app.log.info({ signal }, "shutting down");
    app.close().finally(() => process.exit(0));
  });
}

await app.listen({ port: config.port, host: "0.0.0.0" });
app.log.info({ port: config.port }, "DeltaG server listening");
