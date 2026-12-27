import { spawn } from "node:child_process";

const services = [
  ["notify", "apps/notify/src/server.ts", "3010"],
  ["channels", "apps/channels/src/server.ts", "3011"],
  ["shipping", "apps/shipping/src/server.ts", "3012"],
  ["mcp", "apps/mcp/src/server.ts", "3013"],
  ["agent", "apps/agent/src/server.ts", "3014"],
  ["bi", "apps/bi/src/server.ts", "3015"],
];

for (const [name, file, port] of services) {
  const child = spawn("npx", ["tsx", file], {
    stdio: "inherit",
    env: { ...process.env, PORT: port },
  });
  child.on("exit", (code) => {
    console.error(`${name} exited ${code}`);
    process.exit(code ?? 1);
  });
}
