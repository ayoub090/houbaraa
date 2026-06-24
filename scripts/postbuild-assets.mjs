/**
 * ============================================================================
 *  POST-BUILD ASSET REPLICATION  (air-gapped self-containment)
 * ----------------------------------------------------------------------------
 *  `next build` with `output: 'standalone'` emits a minimal server under
 *  `.next/standalone/`, but DELIBERATELY omits two trees the running server
 *  still needs:
 *     1. public/            → bundled JetBrains Mono fonts, favicons, etc.
 *     2. .next/static/      → hashed JS/CSS chunks served by the app.
 *
 *  Without copying these, the standalone node would try to fetch missing
 *  assets — fatal on an isolated LAN. This script replicates both into the
 *  standalone output so the folder is 100% offline-portable.
 *
 *  Pure Node (fs.cp), no external deps, cross-platform (Windows/Linux).
 * ============================================================================
 */
import { cp, access, mkdir } from "node:fs/promises";
import { constants as FS } from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const STANDALONE = path.join(ROOT, ".next", "standalone");

async function exists(p) {
  try {
    await access(p, FS.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function replicate(srcRel, destRel) {
  const src = path.join(ROOT, srcRel);
  const dest = path.join(STANDALONE, destRel);
  if (!(await exists(src))) {
    console.warn(`  · skip  ${srcRel} (not present)`);
    return;
  }
  await mkdir(path.dirname(dest), { recursive: true });
  await cp(src, dest, { recursive: true, force: true });
  console.log(`  ✓ copied ${srcRel} → .next/standalone/${destRel}`);
}

async function main() {
  if (!(await exists(STANDALONE))) {
    console.error(
      "✗ .next/standalone not found. Did `next build` run with output:'standalone'?",
    );
    process.exit(1);
  }

  console.log("Replicating offline assets into standalone bundle…");
  await replicate("public", "public");
  await replicate(path.join(".next", "static"), path.join(".next", "static"));
  console.log("Standalone bundle is now self-contained for air-gapped deploy.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
