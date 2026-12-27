import { spawn } from "node:child_process";
import { serviceDir } from "./service-root.mjs";

const services = [
  ["notify", 3010, "playsmart-notify"],
  ["channels", 3011, "playsmart-channels"],
  ["shipping", 3012, "playsmart-shipping"],
  ["mcp", 3013, "playsmart-mcp"],
  ["agent", 3014, "playsmart-agent"],
  ["bi", 3015, "playsmart-bi"],
];

async function healthy(port, service) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/health`);
    if (!response.ok) return false;
    const body = await response.json();
    return body.service === service;
  } catch {
    return false;
  }
}

async function waitFor(port, service) {
  for (let i = 0; i < 40; i += 1) {
    if (await healthy(port, service)) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`${service} on ${port} did not become healthy`);
}

const started = [];
for (const [name, port, service] of services) {
  if (await healthy(port, service)) continue;
  const child = spawn("npm", ["start"], {
    cwd: serviceDir(name),
    stdio: "inherit",
    detached: true,
    env: {
      ...process.env,
      PORT: String(port),
      ALLOW_TEST_OVERRIDES: process.env.ALLOW_TEST_OVERRIDES ?? "1",
    },
  });
  started.push(child);
  child.on("exit", (code) => {
    if (code) console.error(`${name} exited ${code}`);
  });
}

try {
  for (const [, port, service] of services) await waitFor(port, service);
  const [command, ...args] = process.argv.slice(2);
  if (!command) throw new Error("command required");
  const child = spawn(command, args, { stdio: "inherit", env: process.env });
  const code = await new Promise((resolve) => child.on("exit", resolve));
  process.exitCode = code ?? 1;
} finally {
  for (const child of started) {
    if (child.pid) {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        child.kill("SIGTERM");
      }
    }
  }
}
