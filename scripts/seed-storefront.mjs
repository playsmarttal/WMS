import { spawn } from "node:child_process";

const url = process.env.DATABASE_URL?.trim() ?? "";
if (url === "") {
  console.log("storefront seed: nothing to do");
  process.exit(0);
}

const child = spawn(process.execPath, ["./node_modules/tsx/dist/cli.mjs", "src/db/seed-storefront.ts"], {
  stdio: "inherit",
  env: process.env,
});
child.on("exit", (code) => process.exit(code ?? 1));
