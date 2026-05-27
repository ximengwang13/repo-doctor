import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { scanProject } from "../src/scanner.js";

const execFileAsync = promisify(execFile);

async function makeTempProject(files) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "repo-doctor-"));

  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, relative);
    await fs.mkdir(path.dirname(absolute), { recursive: true });
    await fs.writeFile(absolute, content, "utf8");
  }

  return root;
}

test("scores a complete CLI project highly", async () => {
  const root = await makeTempProject({
    "README.md": "# Demo\n\n## Installation\n\nnpm install\n\n## Usage\n\n```bash\ndemo scan .\n```",
    "LICENSE": "MIT License",
    ".gitignore": "node_modules/\n.env\n",
    "package.json": JSON.stringify({
      name: "demo",
      version: "1.0.0",
      description: "Demo CLI",
      license: "MIT",
      bin: { demo: "./bin/demo.js" },
      scripts: { test: "node --test" }
    }),
    "bin/demo.js": "#!/usr/bin/env node\nconsole.log('demo')\n",
    "src/index.js": "export const value = 1;\n",
    "test/index.test.js": "import test from 'node:test';\n",
    ".github/workflows/ci.yml": "name: CI\non: [push]\njobs: {}\n",
    "CONTRIBUTING.md": "# Contributing\n",
    "CHANGELOG.md": "# Changelog\n"
  });

  const report = await scanProject(root);
  assert.equal(report.counts.fail, 0);
  assert.ok(report.score >= 85, `expected score >= 85, got ${report.score}`);
});

test("explains missing basics for a tiny project", async () => {
  const root = await makeTempProject({
    "index.js": "console.log('hello')\n"
  });

  const report = await scanProject(root);
  const readme = report.results.find((result) => result.id === "readme");
  const license = report.results.find((result) => result.id === "license");

  assert.equal(readme.status, "fail");
  assert.equal(license.status, "warn");
  assert.match(readme.why.zh, /说明书/);
  assert.ok(report.score < 80);
});

test("requires .env.example when code reads environment variables", async () => {
  const root = await makeTempProject({
    "README.md": "# Demo\n\n## Installation\n\nnpm install\n\n## Usage\n\nnode index.js\n",
    ".gitignore": ".env\n",
    "index.js": "console.log(process.env.API_KEY)\n"
  });

  const report = await scanProject(root);
  const envExample = report.results.find((result) => result.id === "env-example");

  assert.equal(envExample.status, "fail");
});

test("includes latest git commit when scanning a git repository", async () => {
  const root = await makeTempProject({
    "README.md": "# Git Demo\n\n## Installation\n\nnode index.js\n\n## Usage\n\nnode index.js\n",
    "LICENSE": "MIT License",
    ".gitignore": ".env\n",
    "index.js": "console.log('git demo')\n"
  });

  await execFileAsync("git", ["init"], { cwd: root });
  await execFileAsync("git", ["config", "user.name", "Repo Doctor"], { cwd: root });
  await execFileAsync("git", ["config", "user.email", "repo-doctor@example.com"], { cwd: root });
  await execFileAsync("git", ["add", "."], { cwd: root });
  await execFileAsync("git", ["commit", "-m", "Initial git demo"], { cwd: root });

  const report = await scanProject(root);

  assert.ok(report.git);
  assert.equal(report.git.latestCommit.subject, "Initial git demo");
  assert.match(report.git.latestCommit.shortHash, /^[0-9a-f]{7,}$/);
});
