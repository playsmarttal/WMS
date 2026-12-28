import { spawn } from "node:child_process";
import { serviceDir } from "./service-root.mjs";

const services = [
  ["notify", "3010"],
  ["channels", "3011"],
  ["shipping", "3012"],
  ["mcp", "3013"],
  ["agent", "3014"],
  ["bi", "3015"],
];

for (const [name, port] of services) {
  const child = spawn("npm", ["start"], {
    cwd: serviceDir(name),
    stdio: "inherit",
    env: { ...process.env, PORT: port },
  });
  child.on("exit", (code) => {
    console.error(`${name} exited ${code}`);
    process.exit(code ?? 1);
  });
}
