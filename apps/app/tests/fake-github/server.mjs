// The fake GitHub as a server: `node tests/fake-github/server.mjs --port 4020`.
// Needs Node 22.18 or newer (it runs fake-github.ts through Node's type stripping).
//
//   --port 4020   where to listen (default 4020)
//   --repo acme/app   the one repository it serves
//
// It prints the App id, installation id and the App's private key (PEM) to paste into a test connector, and seeds a few pull requests,
// deployments and alerts. Controls without a GitHub UI:
//   curl -X POST http://127.0.0.1:4020/__fake/429 -d '{"count":3}'
//   curl -X POST http://127.0.0.1:4020/__fake/revoke
//   curl http://127.0.0.1:4020/__fake/state
import { createServer } from "node:http";
import { startFakeGithub } from "./fake-github.ts";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf("--" + name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : fallback;
};
const [owner, name] = flag("repo", "acme/app").split("/");
const port = Number(flag("port", "4020"));
// The GitHub API is on 127.0.0.1:<port + 1>; the control endpoints are on <port>.
const fake = await startFakeGithub({ port: port + 1, owner, name });

const day = 86_400_000;
const ago = (d) => new Date(Date.now() - d * day).toISOString();
fake.addPull({ number: 1, title: "Add export", author: "ada", draft: false, createdAt: ago(3), updatedAt: ago(1) });
fake.addReview(1, { userId: 11, login: "grace", state: "APPROVED" });
fake.addRun("sha1", { name: "ci", conclusion: "failure" });
fake.addPull({ number: 2, title: "Fix login", author: "grace", createdAt: ago(9), updatedAt: ago(5), state: "closed", mergedAt: ago(5) });
fake.addPull({ number: 3, title: "Spike", author: "ada", draft: true, createdAt: ago(1), updatedAt: ago(1) });
fake.addDeployment({ id: 1, environment: "production", ref: "main", createdAt: ago(2) });
fake.addDeploymentStatus(1, { state: "success" });
fake.addAlert("code-scanning", { number: 1, severity: "high", text: "SQL injection" });
fake.addAlert("dependabot", { number: 1, severity: "critical", text: "Prototype pollution" });

const control = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => { body += c; });
  req.on("end", () => {
    const send = (v) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(v)); };
    if (req.url === "/__fake/429") { fake.inject429(Number(JSON.parse(body || "{}").count ?? 1)); return send({ ok: true }); }
    if (req.url === "/__fake/revoke") { fake.revoke(); return send({ ok: true }); }
    if (req.url === "/__fake/state") return send(fake.state());
    res.writeHead(404); res.end();
  });
});
await new Promise((ok) => control.listen(port, "127.0.0.1", ok));

console.log(`fake GitHub API on ${fake.url}  repository ${owner}/${name}  app ${fake.appId}  installation ${fake.installationId}`);
console.log("private key (PEM):\n" + fake.privateKeyPem);
console.log(`Controls on http://127.0.0.1:${port}: POST /__fake/{429,revoke}, GET /__fake/state`);
const stop = async () => { control.close(); await fake.close(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
