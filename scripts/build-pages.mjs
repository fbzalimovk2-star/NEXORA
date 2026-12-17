import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

// Build a separate Next project so auth routes, credentials and database assets
// cannot become part of the static export or affect the server build.
const dir = resolve(".pages");
const base = process.env.PAGES_BASE_PATH ?? "/NEXORA";
if (!/^(?:\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*)*$/.test(base))
  throw Error("Invalid Pages base path");
mkdirSync(join(dir, "app"), { recursive: true });
for (const name of ["package.json", "tsconfig.json", "postcss.config.mjs"])
  copyFileSync(name, join(dir, name));
for (const name of [
  "layout.tsx",
  "dashboard.tsx",
  "globals.css",
  "icon.svg",
  "charts.tsx",
  "data.ts",
  "manage.tsx",
  "reports.tsx",
  "repository.ts",
  "transfer.ts",
  "workspaces.tsx",
]) {
  copyFileSync(join("app", name), join(dir, "app", name));
}
writeFileSync(
  join(dir, "app/page.tsx"),
  'export { default } from "./dashboard";\n',
);
writeFileSync(
  join(dir, "next.config.mjs"),
  "export default " +
    JSON.stringify({
      output: "export",
      basePath: base,
      trailingSlash: true,
      devIndicators: false,
    }),
);
execFileSync(
  process.execPath,
  [resolve("node_modules/next/dist/bin/next"), "build", "--webpack"],
  {
    cwd: dir,
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_NEXORA_MODE: "local",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
);
const out = join(dir, "out");
writeFileSync(join(out, ".nojekyll"), "");
for (const path of readdirSync(out, { recursive: true, withFileTypes: true })) {
  if (path.isDirectory()) continue;
  const file = join(path.parentPath, path.name);
  if (
    !path.isFile() ||
    /prompt|motionsites|\.env|\.map$|\.sql$/i.test(path.name)
  )
    throw Error("Unexpected public file");
  if (
    /\.(js|css|html|txt|json)$/i.test(file) &&
    /supabase\.co|sb_(?:secret|publishable)_|NEXORA_DEV_TOKEN|nexora_session|\/api\/(?:session|repository)|Vineyard-Ops|MotionSites/i.test(
      readFileSync(file, "utf8"),
    )
  )
    throw Error("Unexpected backend or private content in export");
}
const html = readFileSync(join(out, "index.html"), "utf8");
if (
  !html.includes('"' + base + "/_next/") ||
  !html.includes('"' + base + "/icon.svg")
)
  throw Error("Invalid asset paths");
console.log("Verified browser-only export in .pages/out");
