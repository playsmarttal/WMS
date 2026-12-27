import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = process.env.PLAYSMART_SERVICES_ROOT ?? path.resolve(".services");
const repos = ["shop", "notify", "channels", "shipping", "mcp", "agent", "bi"];
const shopRef = process.env.SHOP_GIT_REF ?? "main";

mkdirSync(root, { recursive: true });

for (const name of repos) {
  const dest = path.join(root, name);
  if (existsSync(path.join(dest, "package.json"))) {
    console.log(`using existing ${dest}`);
  } else {
    const cloneArgs = ["clone", "--depth", "1"];
    if (name === "shop" && shopRef !== "main") cloneArgs.push("--branch", shopRef);
    cloneArgs.push(`https://github.com/playsmarttal/${name}.git`, dest);
    const result = spawnSync("git", cloneArgs, { stdio: "inherit" });
    if (result.status) process.exit(result.status ?? 1);
  }
  const install = spawnSync("npm", ["ci"], { cwd: dest, stdio: "inherit" });
  if (install.status) {
    const fallback = spawnSync("npm", ["install"], { cwd: dest, stdio: "inherit" });
    if (fallback.status) process.exit(fallback.status ?? 1);
  }
}
