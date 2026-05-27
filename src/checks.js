import path from "node:path";
import { promises as fs } from "node:fs";
import {
  compactList,
  hasFile,
  listMatchingFiles,
  readTextIfExists
} from "./fs-utils.js";

const TEXT_FILE = /\.(js|jsx|ts|tsx|mjs|cjs|json|md|txt|yml|yaml|env|example|py|rb|go|rs|java|php|cs|sh)$/i;

function msg(zh, en) {
  return { zh, en };
}

function hasUsefulTestScript(packageJson) {
  const testScript = packageJson?.scripts?.test;
  if (!testScript || typeof testScript !== "string") {
    return false;
  }

  return !/no test specified|exit 1|todo|not implemented/i.test(testScript);
}

function hasPackageDependencies(packageJson) {
  return Boolean(
    packageJson &&
      ((packageJson.dependencies && Object.keys(packageJson.dependencies).length > 0) ||
        (packageJson.devDependencies && Object.keys(packageJson.devDependencies).length > 0) ||
        (packageJson.optionalDependencies && Object.keys(packageJson.optionalDependencies).length > 0))
  );
}

function readmeText(ctx) {
  if (!ctx.readmeFile) {
    return "";
  }
  return ctx.textCache.get(ctx.readmeFile) ?? "";
}

function rootBasenameMatches(ctx, matcher) {
  return ctx.files.filter((file) => !file.includes("/") && matcher.test(path.posix.basename(file)));
}

function checkText(text, patterns) {
  return patterns.some((pattern) => pattern.test(text));
}

async function scanForPossibleSecrets(ctx) {
  const suspicious = [];
  const candidates = ctx.files.filter((file) => TEXT_FILE.test(file));
  const limitedCandidates = candidates.slice(0, 400);

  for (const relative of limitedCandidates) {
    if (relative.includes("node_modules/") || relative.includes("fixtures/")) {
      continue;
    }

    if (path.posix.basename(relative) === ".env") {
      suspicious.push(relative);
      continue;
    }

    const absolute = path.join(ctx.root, relative);
    let stat;
    try {
      stat = await fs.stat(absolute);
    } catch {
      continue;
    }

    if (stat.size > 500_000) {
      continue;
    }

    const text = await readTextIfExists(absolute);
    if (!text) {
      continue;
    }

    if (/-----BEGIN (RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----/.test(text)) {
      suspicious.push(relative);
      continue;
    }

    if (/(api[_-]?key|secret|token|password)\s*[:=]\s*["']?[A-Za-z0-9_\-]{24,}/i.test(text)) {
      suspicious.push(relative);
    }
  }

  return suspicious;
}

export const CHECKS = [
  {
    id: "readme",
    weight: 18,
    title: msg("README.md", "README.md"),
    category: msg("基础文件", "Basics"),
    target: msg("项目说明书", "Project guide"),
    why: msg(
      "README.md 是别人打开仓库后最先看的说明书。它应该告诉别人这个项目是做什么的、怎么安装、怎么运行、适合谁使用。",
      "README.md is the first guide people read when they open a repository. It should explain what the project does, how to install it, how to run it, and who it is for."
    ),
    fix: msg(
      "新增 README.md，并至少写清楚：项目用途、安装方法、使用示例、功能列表。",
      "Add README.md with the project purpose, installation steps, usage examples, and feature list."
    ),
    run(ctx) {
      const matches = rootBasenameMatches(ctx, /^readme(\.(md|markdown|txt|rst))?$/i);
      if (matches.length > 0) {
        return {
          status: "pass",
          details: msg(`已找到 ${compactList(matches)}。`, `Found ${compactList(matches)}.`)
        };
      }
      return {
        status: "fail",
        details: msg("没有找到 README 文件。", "No README file was found.")
      };
    }
  },
  {
    id: "readme-install",
    weight: 8,
    title: msg("README 安装说明", "README install section"),
    category: msg("文档", "Documentation"),
    target: msg("告诉别人怎么安装", "Show people how to install"),
    why: msg(
      "别人看到项目后，第一件事通常是尝试安装。如果 README 没有安装步骤，很多人会直接离开。",
      "After people understand a project, they usually try to install it. Without installation steps, many users leave."
    ),
    fix: msg(
      "在 README 中加入“安装”或“Installation”小节，例如 npm、pip、cargo、下载二进制文件等方式。",
      "Add an Installation section to README, such as npm, pip, cargo, or binary download instructions."
    ),
    run(ctx) {
      if (!ctx.readmeFile) {
        return { status: "skip", details: msg("缺少 README，暂时跳过。", "Skipped because README is missing.") };
      }

      const text = readmeText(ctx);
      const ok = checkText(text, [/安装/, /install/i, /setup/i, /getting started/i, /quick start/i]);
      return ok
        ? { status: "pass", details: msg("README 中包含安装或快速开始说明。", "README includes installation or quick-start instructions.") }
        : { status: "warn", details: msg("README 中没有明显的安装说明。", "README does not appear to include installation instructions.") };
    }
  },
  {
    id: "readme-usage",
    weight: 8,
    title: msg("README 使用示例", "README usage example"),
    category: msg("文档", "Documentation"),
    target: msg("告诉别人怎么使用", "Show people how to use it"),
    why: msg(
      "使用示例能让别人马上知道工具的真实效果。对 CLI 项目来说，命令示例尤其重要。",
      "Usage examples show the real result quickly. For CLI projects, command examples are especially important."
    ),
    fix: msg(
      "在 README 中加入“使用”或“Usage”小节，放 1 到 3 个真实命令和输出示例。",
      "Add a Usage section with 1 to 3 real commands and output examples."
    ),
    run(ctx) {
      if (!ctx.readmeFile) {
        return { status: "skip", details: msg("缺少 README，暂时跳过。", "Skipped because README is missing.") };
      }

      const text = readmeText(ctx);
      const ok = checkText(text, [/使用/, /usage/i, /example/i, /示例/, /```/]);
      return ok
        ? { status: "pass", details: msg("README 中包含使用示例。", "README includes usage examples.") }
        : { status: "warn", details: msg("README 中没有明显的使用示例。", "README does not appear to include usage examples.") };
    }
  },
  {
    id: "license",
    weight: 10,
    title: msg("LICENSE", "LICENSE"),
    category: msg("基础文件", "Basics"),
    target: msg("告诉别人代码能不能用", "Tell others whether they can use the code"),
    why: msg(
      "LICENSE 是开源许可证。没有许可证时，别人通常不能放心复制、修改或商用你的代码。",
      "LICENSE is the open source license. Without one, people usually cannot safely copy, modify, or use your code commercially."
    ),
    fix: msg(
      "新增 LICENSE 文件。新手常用 MIT License，因为它简单宽松；如果项目有特殊要求，再选择其他许可证。",
      "Add a LICENSE file. MIT is a common beginner-friendly choice because it is simple and permissive."
    ),
    run(ctx) {
      const matches = rootBasenameMatches(ctx, /^(license|licence|copying)(\.(md|txt))?$/i);
      if (matches.length > 0) {
        return {
          status: "pass",
          details: msg(`已找到 ${compactList(matches)}。`, `Found ${compactList(matches)}.`)
        };
      }
      return { status: "warn", details: msg("没有找到 LICENSE 文件。", "No LICENSE file was found.") };
    }
  },
  {
    id: "gitignore",
    weight: 7,
    title: msg(".gitignore", ".gitignore"),
    category: msg("基础文件", "Basics"),
    target: msg("避免上传不该上传的文件", "Avoid committing files that should stay local"),
    why: msg(
      ".gitignore 会告诉 Git 哪些文件不要上传，例如 node_modules、缓存、构建产物、系统文件和本地环境文件。",
      ".gitignore tells Git which files not to commit, such as node_modules, caches, build output, system files, and local environment files."
    ),
    fix: msg(
      "新增 .gitignore，并根据项目类型忽略依赖目录、构建目录、日志、.env、本地 IDE 文件。",
      "Add .gitignore and ignore dependency folders, build output, logs, .env files, and local IDE files."
    ),
    run(ctx) {
      return hasFile(ctx.files, /^\.gitignore$/)
        ? { status: "pass", details: msg("已找到 .gitignore。", "Found .gitignore.") }
        : { status: "warn", details: msg("没有找到 .gitignore。", "No .gitignore file was found.") };
    }
  },
  {
    id: "package-json",
    weight: 8,
    title: msg("package.json 元信息", "package.json metadata"),
    category: msg("Node.js", "Node.js"),
    target: msg("让 Node 项目可以被安装和发布", "Make a Node project installable and publishable"),
    why: msg(
      "package.json 是 Node.js 项目的身份证。它记录项目名、版本、命令、许可证、CLI 入口等信息。",
      "package.json is the identity card for a Node.js project. It records the name, version, commands, license, CLI entry, and more."
    ),
    fix: msg(
      "补全 package.json 中的 name、version、description、license、scripts；CLI 项目还应添加 bin 字段。",
      "Fill package.json name, version, description, license, and scripts. CLI projects should also include the bin field."
    ),
    run(ctx) {
      if (!ctx.packageJson) {
        return { status: "skip", details: msg("不是 Node.js 项目，暂时跳过。", "Skipped because this does not look like a Node.js project.") };
      }

      const missing = [];
      for (const field of ["name", "version", "description", "license"]) {
        if (!ctx.packageJson[field]) {
          missing.push(field);
        }
      }

      if (!ctx.packageJson.scripts || Object.keys(ctx.packageJson.scripts).length === 0) {
        missing.push("scripts");
      }

      if (missing.length === 0) {
        return { status: "pass", details: msg("package.json 的基础信息比较完整。", "package.json has the expected basic metadata.") };
      }

      return {
        status: "warn",
        details: msg(`package.json 缺少：${missing.join(", ")}。`, `package.json is missing: ${missing.join(", ")}.`)
      };
    }
  },
  {
    id: "cli-bin",
    weight: 5,
    title: msg("CLI 入口", "CLI entry"),
    category: msg("Node.js", "Node.js"),
    target: msg("让用户可以直接运行命令", "Let users run the command directly"),
    why: msg(
      "如果这是命令行工具，package.json 的 bin 字段会把命令名映射到真正的入口文件，用户才能通过 npx 或全局安装来运行。",
      "For command-line tools, package.json bin maps the command name to the real entry file so users can run it with npx or a global install."
    ),
    fix: msg(
      "在 package.json 中添加 bin 字段，例如：\"bin\": { \"repo-doctor\": \"./bin/repo-doctor.js\" }。",
      "Add a bin field to package.json, for example: \"bin\": { \"repo-doctor\": \"./bin/repo-doctor.js\" }."
    ),
    run(ctx) {
      if (!ctx.packageJson) {
        return { status: "skip", details: msg("不是 Node.js 项目，暂时跳过。", "Skipped because this does not look like a Node.js project.") };
      }

      if (!ctx.packageJson.bin) {
        return { status: "skip", details: msg("没有声明 CLI 入口，可能不是命令行项目。", "Skipped because no CLI entry is declared.") };
      }

      const entries = typeof ctx.packageJson.bin === "string" ? [ctx.packageJson.bin] : Object.values(ctx.packageJson.bin);
      const missing = entries.filter((entry) => !ctx.files.includes(entry.replace(/^\.\//, "")));

      if (missing.length === 0) {
        return { status: "pass", details: msg("已找到 package.json 中声明的 CLI 入口文件。", "Found the CLI entry file declared in package.json.") };
      }

      return {
        status: "fail",
        details: msg(`bin 指向的文件不存在：${missing.join(", ")}。`, `bin points to missing files: ${missing.join(", ")}.`)
      };
    }
  },
  {
    id: "tests",
    weight: 8,
    title: msg("测试命令", "Test command"),
    category: msg("质量保障", "Quality"),
    target: msg("证明项目能被验证", "Prove the project can be verified"),
    why: msg(
      "测试命令让别人知道如何检查项目有没有坏。即使只有少量测试，也比完全没有验证方式更可信。",
      "A test command tells people how to check whether the project is broken. Even a small test suite is more trustworthy than no verification path."
    ),
    fix: msg(
      "添加可运行的测试命令，例如 package.json 的 scripts.test、Makefile 的 test 目标，或项目文档中的测试步骤。",
      "Add a runnable test command, such as package.json scripts.test, a Makefile test target, or documented test steps."
    ),
    run(ctx) {
      const hasPackageTest = hasUsefulTestScript(ctx.packageJson);
      const hasMakefile = hasFile(ctx.files, /^Makefile$/i);
      const hasPytestConfig = hasFile(ctx.files, /^(pytest\.ini|tox\.ini)$/i) || Boolean(ctx.pyprojectText && /pytest|unittest/i.test(ctx.pyprojectText));

      if (hasPackageTest || hasMakefile || hasPytestConfig) {
        return { status: "pass", details: msg("已找到可用的测试入口。", "Found a usable test entry point.") };
      }

      return { status: "warn", details: msg("没有找到明显的测试命令。", "No obvious test command was found.") };
    }
  },
  {
    id: "test-files",
    weight: 6,
    title: msg("测试文件", "Test files"),
    category: msg("质量保障", "Quality"),
    target: msg("让代码变化更安全", "Make code changes safer"),
    why: msg(
      "测试文件能自动验证核心功能。别人贡献代码时，也能先跑测试，减少把项目改坏的机会。",
      "Test files automatically verify core behavior. Contributors can run them before changing code, reducing the chance of breaking the project."
    ),
    fix: msg(
      "新增 test、tests、__tests__ 目录，或添加 *.test.js、*.spec.ts、test_*.py 等测试文件。",
      "Add a test, tests, or __tests__ folder, or files such as *.test.js, *.spec.ts, or test_*.py."
    ),
    run(ctx) {
      const matches = listMatchingFiles(
        ctx.files,
        /(^|\/)(test|tests|__tests__)\/|(\.test|\.spec)\.(js|jsx|ts|tsx|mjs|cjs)$|(^|\/)test_.*\.py$/i
      );
      if (matches.length > 0) {
        return { status: "pass", details: msg(`已找到 ${compactList(matches)}。`, `Found ${compactList(matches)}.`) };
      }
      return { status: "warn", details: msg("没有找到测试文件。", "No test files were found.") };
    }
  },
  {
    id: "github-actions",
    weight: 8,
    title: msg("GitHub Actions", "GitHub Actions"),
    category: msg("自动化", "Automation"),
    target: msg("每次提交后自动检查", "Run checks automatically after every push"),
    why: msg(
      "GitHub Actions 可以在 push 或 pull request 后自动运行测试、扫描和构建，不需要你自己买服务器。",
      "GitHub Actions can run tests, scans, and builds automatically after push or pull request events without your own server."
    ),
    fix: msg(
      "新增 .github/workflows/ci.yml，并配置 push、pull_request 时运行测试或 repo-doctor 扫描。",
      "Add .github/workflows/ci.yml and run tests or repo-doctor scans on push and pull_request."
    ),
    run(ctx) {
      const matches = listMatchingFiles(ctx.files, /^\.github\/workflows\/.+\.(yml|yaml)$/i);
      if (matches.length > 0) {
        return { status: "pass", details: msg(`已找到 ${compactList(matches)}。`, `Found ${compactList(matches)}.`) };
      }
      return { status: "warn", details: msg("没有找到 GitHub Actions 工作流。", "No GitHub Actions workflow was found.") };
    }
  },
  {
    id: "env-example",
    weight: 6,
    title: msg(".env.example", ".env.example"),
    category: msg("配置", "Configuration"),
    target: msg("说明需要哪些环境变量", "Document required environment variables"),
    why: msg(
      ".env.example 是环境变量模板。项目需要 API_KEY、DATABASE_URL 等配置时，它能告诉别人要准备哪些变量，但不会泄露真实密钥。",
      ".env.example is an environment-variable template. If a project needs API_KEY, DATABASE_URL, or similar values, it shows what to configure without leaking real secrets."
    ),
    fix: msg(
      "如果项目读取环境变量，添加 .env.example，只写变量名和示例值，不要写真实密码或真实 token。",
      "If the project reads environment variables, add .env.example with variable names and sample values only, never real passwords or tokens."
    ),
    run(ctx) {
      const envRefs = ctx.files.some((file) => {
        if (/^(test|tests|__tests__|docs|examples)\//i.test(file) || /(\.test|\.spec)\.(js|jsx|ts|tsx|mjs|cjs)$/i.test(file)) {
          return false;
        }

        const text = ctx.textCache.get(file) ?? "";
        return [
          /process\.env\.([A-Z][A-Z0-9_]*)/,
          /process\.env\[['"]([A-Z][A-Z0-9_]*)['"]\]/,
          /import\.meta\.env\.([A-Z][A-Z0-9_]*)/,
          /Deno\.env\.get\(['"]([A-Z][A-Z0-9_]*)['"]\)/,
          /os\.environ(\.get)?\(['"]([A-Z][A-Z0-9_]*)['"]\)/,
          /dotenv\.config\(/,
          /load_dotenv\(/
        ].some((pattern) => pattern.test(text));
      });

      if (!envRefs) {
        return { status: "skip", details: msg("没有发现环境变量使用痕迹，暂时跳过。", "Skipped because no environment-variable usage was detected.") };
      }

      const hasExample = hasFile(ctx.files, /(^|\/)\.env\.example$/i) || hasFile(ctx.files, /(^|\/)env\.example$/i);
      return hasExample
        ? { status: "pass", details: msg("已找到 .env.example。", "Found .env.example.") }
        : { status: "fail", details: msg("项目似乎使用了环境变量，但没有 .env.example。", "The project appears to use environment variables but has no .env.example.") };
    }
  },
  {
    id: "dependency-lock",
    weight: 5,
    title: msg("依赖锁文件", "Dependency lockfile"),
    category: msg("可复现安装", "Reproducible installs"),
    target: msg("让别人安装到相同依赖版本", "Let others install the same dependency versions"),
    why: msg(
      "锁文件会记录精确依赖版本，减少“我电脑能跑、你电脑不能跑”的问题。",
      "A lockfile records exact dependency versions and reduces works-on-my-machine problems."
    ),
    fix: msg(
      "根据包管理器提交 package-lock.json、pnpm-lock.yaml、yarn.lock、bun.lockb、uv.lock、poetry.lock 或 Cargo.lock。",
      "Commit the lockfile for your package manager, such as package-lock.json, pnpm-lock.yaml, yarn.lock, bun.lockb, uv.lock, poetry.lock, or Cargo.lock."
    ),
    run(ctx) {
      const needsNodeLock = hasPackageDependencies(ctx.packageJson);
      const hasPythonDeps = hasFile(ctx.files, /^(pyproject\.toml|requirements\.txt)$/i);
      const hasRustDeps = hasFile(ctx.files, /^Cargo\.toml$/i);

      if (!needsNodeLock && !hasPythonDeps && !hasRustDeps) {
        return { status: "skip", details: msg("没有发现需要锁定的依赖声明，暂时跳过。", "Skipped because no dependency manifest requiring a lockfile was detected.") };
      }

      const matches = listMatchingFiles(
        ctx.files,
        /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb|uv\.lock|poetry\.lock|Cargo\.lock)$/i
      );

      if (matches.length > 0) {
        return { status: "pass", details: msg(`已找到 ${compactList(matches)}。`, `Found ${compactList(matches)}.`) };
      }

      return { status: "warn", details: msg("没有找到依赖锁文件。", "No dependency lockfile was found.") };
    }
  },
  {
    id: "contributing",
    weight: 4,
    title: msg("CONTRIBUTING.md", "CONTRIBUTING.md"),
    category: msg("协作", "Collaboration"),
    target: msg("告诉别人怎么贡献代码", "Tell people how to contribute"),
    why: msg(
      "CONTRIBUTING.md 会说明如何提 issue、如何开 PR、如何运行测试。它能降低新贡献者的参与成本。",
      "CONTRIBUTING.md explains how to open issues, send pull requests, and run tests. It lowers the cost for new contributors."
    ),
    fix: msg(
      "新增 CONTRIBUTING.md，写清楚开发环境、分支规则、提交 PR 前要跑哪些命令。",
      "Add CONTRIBUTING.md with setup steps, branch rules, and commands to run before opening a pull request."
    ),
    run(ctx) {
      const matches = rootBasenameMatches(ctx, /^contributing(\.md|\.txt|\.rst)?$/i);
      if (matches.length > 0) {
        return { status: "pass", details: msg(`已找到 ${compactList(matches)}。`, `Found ${compactList(matches)}.`) };
      }
      return { status: "warn", details: msg("没有找到 CONTRIBUTING.md。", "No CONTRIBUTING.md file was found.") };
    }
  },
  {
    id: "changelog",
    weight: 3,
    title: msg("CHANGELOG.md", "CHANGELOG.md"),
    category: msg("发布", "Release"),
    target: msg("记录版本变化", "Record version changes"),
    why: msg(
      "CHANGELOG.md 会记录每个版本新增、修复、破坏性变更。别人升级时能知道风险。",
      "CHANGELOG.md records features, fixes, and breaking changes for each version so users can understand upgrade risks."
    ),
    fix: msg(
      "新增 CHANGELOG.md，从 0.1.0 开始记录初始功能，后续每次发布更新。",
      "Add CHANGELOG.md and start with 0.1.0, then update it for future releases."
    ),
    run(ctx) {
      const matches = rootBasenameMatches(ctx, /^(changelog|changes|release-notes)(\.md|\.txt|\.rst)?$/i);
      if (matches.length > 0) {
        return { status: "pass", details: msg(`已找到 ${compactList(matches)}。`, `Found ${compactList(matches)}.`) };
      }
      return { status: "warn", details: msg("没有找到 CHANGELOG.md。", "No CHANGELOG.md file was found.") };
    }
  },
  {
    id: "secret-hygiene",
    weight: 10,
    title: msg("密钥与隐私", "Secrets and privacy"),
    category: msg("安全", "Security"),
    target: msg("避免把密码和 token 上传到 GitHub", "Avoid committing passwords and tokens"),
    why: msg(
      "公开仓库里不能出现真实密码、私钥、API token 或 .env 文件。泄露后别人可能使用你的账号、接口额度或数据库。",
      "Public repositories must not contain real passwords, private keys, API tokens, or .env files. Leaks can expose your account, API quota, or database."
    ),
    fix: msg(
      "删除真实密钥，撤销已经泄露的 token，把 .env 加入 .gitignore，只提交 .env.example。",
      "Remove real secrets, revoke leaked tokens, add .env to .gitignore, and commit only .env.example."
    ),
    async run(ctx) {
      const suspicious = await scanForPossibleSecrets(ctx);
      if (suspicious.length === 0) {
        return { status: "pass", details: msg("没有发现明显的密钥或 .env 文件。", "No obvious secrets or .env files were detected.") };
      }

      return {
        status: "fail",
        details: msg(`发现可能敏感文件或内容：${compactList(suspicious)}。`, `Found possible sensitive files or content: ${compactList(suspicious)}.`)
      };
    }
  },
  {
    id: "source-structure",
    weight: 5,
    title: msg("源码结构", "Source structure"),
    category: msg("可维护性", "Maintainability"),
    target: msg("让别人容易找到核心代码", "Help people find the main code"),
    why: msg(
      "清晰的源码结构能让别人快速理解项目。常见做法是把核心代码放在 src、lib、app、packages 等目录。",
      "A clear source structure helps people understand a project quickly. Common folders include src, lib, app, and packages."
    ),
    fix: msg(
      "如果项目变大，把核心代码整理到 src、lib、app 或 packages 目录，并在 README 中说明入口。",
      "As the project grows, organize core code into src, lib, app, or packages, and document the entry point in README."
    ),
    run(ctx) {
      const matches = listMatchingFiles(ctx.files, /^(src|lib|app|packages|cmd|internal)\//i);
      if (matches.length > 0) {
        return { status: "pass", details: msg(`已找到源码目录，例如 ${compactList(matches, 2)}。`, `Found source folders, for example ${compactList(matches, 2)}.`) };
      }

      return { status: "warn", details: msg("没有发现常见源码目录。", "No common source folder was detected.") };
    }
  }
];

export function getCheckById(id) {
  const normalized = id.toLowerCase();
  return CHECKS.find((check) => check.id === normalized || check.title.zh.toLowerCase() === normalized || check.title.en.toLowerCase() === normalized);
}
