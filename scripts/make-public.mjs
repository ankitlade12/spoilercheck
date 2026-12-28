// Copies both sites to dist/ and points Patch Desk at SpoilerCheck's public address.
//   node scripts/make-public.mjs https://spoilercheck.pages.dev
import { execFileSync } from "node:child_process";
import { cp, readFile, rm, writeFile } from "node:fs/promises";

const address = new URL(process.argv[2] ?? "");
if (address.protocol !== "https:" || address.pathname !== "/") throw new Error("Give SpoilerCheck's public https address, with no path.");

await rm("dist", { recursive: true, force: true });
for (const name of ["site", "desk"]) await cp(name, `dist/${name}`, { recursive: true });
for (const file of ["index.html", "agent-manifest.json", "patch_desk.hocon"]) {
  const text = await readFile(`dist/desk/${file}`, "utf8");
  await writeFile(`dist/desk/${file}`, text.replaceAll("http://localhost:8080", address.origin));
}
execFileSync("node", ["vendor/skills/agentify-website/scripts/build_network.mjs", "dist/desk/patch_desk.hocon", "--manifest", "dist/desk/agent-manifest.json"], { stdio: "inherit" });
