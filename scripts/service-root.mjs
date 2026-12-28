import { existsSync } from "node:fs";
import path from "node:path";

export function servicesRoot() {
  return process.env.PLAYSMART_SERVICES_ROOT ?? path.resolve(".services");
}

export function serviceDir(name) {
  const root = servicesRoot();
  const candidates = [path.join(root, name), path.join(root, `playsmart-${name}`)];
  const found = candidates.find((dir) => existsSync(path.join(dir, "package.json")));
  if (!found) {
    throw new Error(
      `Missing ${name} repo. Run npm run clone:services or set PLAYSMART_SERVICES_ROOT to a folder of cloned service repos.`,
    );
  }
  return found;
}
