import { promises as fs } from "node:fs";
import path from "node:path";
import { CHECKS } from "./checks.js";
import { findProjectFiles, readJsonIfExists, readTextIfExists } from "./fs-utils.js";
import { getGitInfo } from "./git-info.js";

const TEXT_CACHE_PATTERN = /\.(js|jsx|ts|tsx|mjs|cjs|json|md|txt|yml|yaml|toml|py|env|example)$/i;

export async function createProjectContext(root) {
  const files = await findProjectFiles(root);
  const readmeFile =
    files.find((file) => !file.includes("/") && /^readme(\.(md|markdown|txt|rst))?$/i.test(path.posix.basename(file))) ??
    files.find((file) => /^readme(\.(md|markdown|txt|rst))?$/i.test(path.posix.basename(file)));
  const packageJson = await readJsonIfExists(path.join(root, "package.json"));
  const pyprojectText = await readTextIfExists(path.join(root, "pyproject.toml"));
  const textCache = new Map();

  const textFiles = files.filter((file) => TEXT_CACHE_PATTERN.test(file)).slice(0, 500);
  await Promise.all(
    textFiles.map(async (file) => {
      const absolute = path.join(root, file);
      let stat;
      try {
        stat = await fs.stat(absolute);
      } catch {
        return;
      }

      if (stat.size > 600_000) {
        return;
      }

      const text = await readTextIfExists(absolute);
      if (text !== null) {
        textCache.set(file, text);
      }
    })
  );

  return {
    root,
    files,
    readmeFile,
    packageJson,
    pyprojectText,
    textCache
  };
}

export async function scanProject(targetPath = ".", options = {}) {
  const root = path.resolve(targetPath);
  const stat = await fs.stat(root).catch(() => null);

  if (!stat) {
    throw new Error(`Path does not exist: ${root}`);
  }

  if (!stat.isDirectory()) {
    throw new Error(`Path is not a directory: ${root}`);
  }

  const ctx = await createProjectContext(root);
  const selectedChecks = CHECKS.filter((check) => !options.only || options.only.includes(check.id));
  const results = [];

  for (const check of selectedChecks) {
    try {
      const result = await check.run(ctx);
      results.push({
        id: check.id,
        title: check.title,
        category: check.category,
        target: check.target,
        why: check.why,
        fix: check.fix,
        weight: check.weight,
        status: result.status,
        details: result.details
      });
    } catch (error) {
      results.push({
        id: check.id,
        title: check.title,
        category: check.category,
        target: check.target,
        why: check.why,
        fix: check.fix,
        weight: check.weight,
        status: "fail",
        details: {
          zh: `检查失败：${error.message}`,
          en: `Check failed: ${error.message}`
        }
      });
    }
  }

  const score = calculateScore(results);
  const git = await getGitInfo(root);

  return {
    root,
    git,
    fileCount: ctx.files.length,
    score,
    grade: gradeForScore(score),
    counts: countStatuses(results),
    results
  };
}

export function calculateScore(results) {
  let earned = 0;
  let possible = 0;

  for (const result of results) {
    if (result.status === "skip") {
      continue;
    }

    possible += result.weight;

    if (result.status === "pass") {
      earned += result.weight;
    } else if (result.status === "warn") {
      earned += result.weight * 0.5;
    }
  }

  if (possible === 0) {
    return 0;
  }

  return Math.round((earned / possible) * 100);
}

export function gradeForScore(score) {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

function countStatuses(results) {
  return results.reduce(
    (counts, result) => {
      counts[result.status] += 1;
      return counts;
    },
    { pass: 0, warn: 0, fail: 0, skip: 0 }
  );
}
