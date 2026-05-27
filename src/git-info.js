import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const SEPARATOR = "\x1f";

async function runGit(root, args) {
  const result = await execFileAsync("git", ["-C", root, ...args], {
    encoding: "utf8",
    maxBuffer: 1024 * 1024
  });
  return result.stdout.trim();
}

export async function getGitInfo(root) {
  try {
    const insideWorkTree = await runGit(root, ["rev-parse", "--is-inside-work-tree"]);
    if (insideWorkTree !== "true") {
      return null;
    }
  } catch {
    return null;
  }

  const branch = await readBranch(root);
  const latestCommit = await readLatestCommit(root);

  return {
    branch,
    latestCommit
  };
}

async function readBranch(root) {
  try {
    const branch = await runGit(root, ["branch", "--show-current"]);
    if (branch) {
      return branch;
    }
  } catch {
    // Ignore and try detached HEAD below.
  }

  try {
    const shortHash = await runGit(root, ["rev-parse", "--short", "HEAD"]);
    return shortHash ? `detached@${shortHash}` : null;
  } catch {
    return null;
  }
}

async function readLatestCommit(root) {
  try {
    const output = await runGit(root, [
      "log",
      "-1",
      `--pretty=format:%H${SEPARATOR}%h${SEPARATOR}%an${SEPARATOR}%ae${SEPARATOR}%ad${SEPARATOR}%s`,
      "--date=short"
    ]);

    if (!output) {
      return null;
    }

    const [hash, shortHash, authorName, authorEmail, date, subject] = output.split(SEPARATOR);
    return {
      hash,
      shortHash,
      authorName,
      authorEmail,
      date,
      subject
    };
  } catch {
    return null;
  }
}
