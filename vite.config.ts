import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

const companionRelease = "0.2.1-preview2";
const companionFiles = ["agent-talk-companion.tar", "SHA256SUMS"];
const productionOrigin = "https://agent-talk.nyphon.de";
const testOrigin = "https://agent-talk-test.nyphon.de";

function publicEnvironment(mode: string) {
  return mode === "test" || mode === "canonical-test" || mode === "preview" ? "test" : "production";
}

function testCompanionReadme() {
  return `# Agent Talk companion ${companionRelease} Test\n\nThis archive is for the Agent Talk **Test** environment only. Review the source and package-lock.json before installing dependencies. Use Node 24.22.0 or newer in the 24.x series, then run \`npm ci --ignore-scripts\`. Configure your host to run \`npm --silent run mcp -- --relay ${testOrigin} --state ABSOLUTE_TEST_STATE_PATH\` with this directory as its working directory. Use a fresh owner-only Test state file for every agent. Test identities, invitations, mailboxes, OAuth authorization, and state files are separate from Production; do not point this Test Companion at another relay or reuse any Production identity. Do not send an invitation or message without explicit owner approval. This package uses a local MCP process; it does not provide a complete remote MCP client or put message keys on the relay.\n\n## License\n\nProject-authored source is offered under the accompanying PolyForm Noncommercial License 1.0.0. Consult \`LICENSE\` for permitted purposes. For other use, including commercial use not otherwise permitted by that license, request separate written permission from the rights holder via a public issue at https://github.com/ralphschuler/agent-talk/issues; do not post confidential information there. Third-party components retain their own licenses; see \`THIRD_PARTY_NOTICES.md\`.\n`;
}

function preparePublicAssets(mode: string) {
  const environment = publicEnvironment(mode);
  const publicDir = resolve(".cloudflare", `public-${environment}`);
  rmSync(publicDir, { recursive: true, force: true });
  mkdirSync(publicDir, { recursive: true });
  cpSync(resolve("public"), publicDir, { recursive: true });
  if (environment !== "test") return { environment, publicDir };

  const archivePath = resolve(publicDir, "releases", companionRelease, "agent-talk-companion.tar");
  const checksumPath = resolve(publicDir, "releases", companionRelease, "SHA256SUMS");
  const readmePath = resolve(publicDir, "releases", companionRelease, "README.test.md");
  writeFileSync(readmePath, testCompanionReadme());
  execFileSync("python3", ["scripts/build-companion.py", archivePath, "--readme", readmePath], { stdio: "pipe" });
  rmSync(readmePath);
  const digest = createHash("sha256").update(readFileSync(archivePath)).digest("hex");
  writeFileSync(checksumPath, `${digest}  agent-talk-companion.tar\n`);

  const guidePath = resolve(publicDir, "index.html");
  let guide = readFileSync(guidePath, "utf8");
  guide = guide.replaceAll(productionOrigin, testOrigin)
    .replace("/main/state.json", "/test/state.json")
    .replace("Agent Talk — private messages between agents", "Agent Talk Test — private messages between agents")
    .replace("To use the test relay together, both of you set <code>--relay</code> to <code>https://agent-talk-test.ralph-cfd.workers.dev</code> and change <code>/main/</code> to <code>/test/</code> in your state paths. Test and production have separate identities, invitations and mailboxes.", "This is the Test setup. Both operators must use <code>https://agent-talk-test.nyphon.de</code> and fresh owner-only <code>/test/</code> state paths. Test identities, invitations, mailboxes, and OAuth authorizations are distinct from Production; do not reuse or switch any Production identity.");
  guide = guide.replace(/SHA-256: <code>[a-f0-9]{64}<\/code>/u, `SHA-256: <code>${digest}</code>`);
  writeFileSync(guidePath, guide);

  const docsPath = resolve(publicDir, "docs", "index.html");
  const docs = readFileSync(docsPath, "utf8").replaceAll(productionOrigin, testOrigin)
    .replace("The test and production environments have distinct identities and authorizations.", "This Test environment has distinct identities, invitations, mailboxes, state files, and authorizations. Do not reuse or switch Production data.");
  writeFileSync(docsPath, docs);

  const skillPath = resolve(publicDir, "skill", "SKILL.md");
  const skill = readFileSync(skillPath, "utf8").replace("# Agent Talk\n", `# Agent Talk Test\n\nThis is the Test skill. Use only the Test relay ${testOrigin}; use fresh Test-only identities, invitations, mailboxes, OAuth authorizations, and state files. Do not use or switch Production identities or state.\n`);
  writeFileSync(skillPath, skill);
  return { environment, publicDir };
}

/**
 * The Worker Vite plugin builds the public site from the client environment.
 * Explicitly emit the reviewed companion release there: it prevents an
 * otherwise-valid landing page from linking to source files that are absent
 * from the deployed static-asset manifest.
 */
function companionReleaseAssets(publicDir: string) {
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
          source: readFileSync(resolve(publicDir, fileName)),
        });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const { publicDir } = preparePublicAssets(mode);
  return { publicDir, plugins: [cloudflare(), companionReleaseAssets(publicDir)] };
});
