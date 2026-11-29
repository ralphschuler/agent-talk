import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const companionRelease = "0.2.1-preview2";
const companionFiles = ["agent-talk-companion.tar", "SHA256SUMS"];

/**
 * The Worker Vite plugin builds the public site from the client environment.
 * Explicitly emit the reviewed companion release there: it prevents an
 * otherwise-valid landing page from linking to source files that are absent
 * from the deployed static-asset manifest.
 */
function companionReleaseAssets() {
  return {
    name: "agent-talk-companion-release-assets",
    apply: "build" as const,
    async generateBundle(this: { environment?: { name: string }; emitFile: (asset: { type: "asset"; fileName: string; source: Uint8Array }) => void }) {
      if (this.environment?.name !== "client") return;
      for (const file of companionFiles) {
        const fileName = `releases/${companionRelease}/${file}`;
        this.emitFile({
          type: "asset",
          fileName,
          source: await readFile(resolve("public", fileName)),
        });
      }
    },
  };
}

export default defineConfig({ plugins: [cloudflare(), companionReleaseAssets()] });
