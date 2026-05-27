import { promises as fs } from "node:fs";
import path from "node:path";

const IGNORED_DIRS = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "dist",
  "build",
  "coverage",
  ".next",
  ".nuxt",
  ".turbo",
  ".cache",
  "target",
  "__pycache__",
  ".venv",
  "venv",
  "env"
]);

export function toPosix(filePath) {
  return filePath.split(path.sep).join("/");
}

export async function pathExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function readTextIfExists(filePath) {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch {
    return null;
  }
}

export async function readJsonIfExists(filePath) {
  const text = await readTextIfExists(filePath);
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function findProjectFiles(root, options = {}) {
  const maxFiles = options.maxFiles ?? 8000;
  const files = [];

  async function walk(currentDir) {
    if (files.length >= maxFiles) {
      return;
    }

    let entries;
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (files.length >= maxFiles) {
        return;
      }

      const absolute = path.join(currentDir, entry.name);
      const relative = toPosix(path.relative(root, absolute));

      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          await walk(absolute);
        }
        continue;
      }

      if (entry.isFile()) {
        files.push(relative);
      }
    }
  }

  await walk(root);
  return files;
}

export function hasFile(files, matcher) {
  return files.some((file) => matcher.test(file));
}

export function listMatchingFiles(files, matcher) {
  return files.filter((file) => matcher.test(file));
}

export function basenameMatches(files, matcher) {
  return files.filter((file) => matcher.test(path.posix.basename(file)));
}

export function compactList(items, limit = 4) {
  const filtered = items.filter(Boolean);
  if (filtered.length <= limit) {
    return filtered.join(", ");
  }
  return `${filtered.slice(0, limit).join(", ")} +${filtered.length - limit} more`;
}
