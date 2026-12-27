import { spawn } from "node:child_process";

const services = [
  ["notify", "apps/notify/src/server.ts", 3010, "playsmart-notify"],
  ["channels", "apps/channels/src/server.ts", 3011, "playsmart-channels"],
  ["shipping", "apps/shipping/src/server.ts", 3012, "playsmart-shipping"],
  ["mcp", "apps/mcp/src/server.ts", 3013, "playsmart-mcp"],
  ["agent", "apps/agent/src/server.ts", 3014, "playsmart-agent"],
  ["bi", "apps/bi/src/server.ts", 3015, "playsmart-bi"],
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
for (const [name, file, port, service] of services) {
  if (await healthy(port, service)) continue;
  const child = spawn("npx", ["tsx", file], {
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
  for (const [, , port, service] of services) await waitFor(port, service);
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
