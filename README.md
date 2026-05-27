# Repo Doctor

中文说明 | English Guide

Repo Doctor is a zero-dependency CLI that checks whether a GitHub repository is ready to share as an open source project.

Repo Doctor 是一个零依赖的 GitHub 项目体检工具。它会扫描仓库，给出健康分数，并解释每个文件或配置的作用。

## 中文说明

### 这个项目是做什么的

Repo Doctor 就像“GitHub 项目体检医生”。它会检查一个项目是否具备开源项目常见的基础内容，例如 `README.md`、`LICENSE`、`.gitignore`、测试、GitHub Actions、`.env.example` 等。

它不只是告诉你“缺什么”，还会解释：

- 这个文件是干嘛的
- 为什么它对开源项目重要
- 应该怎么补上

这个项目适合新手整理自己的 GitHub 项目，也适合维护者在每次提交代码后自动检查项目质量。

### 主要功能

- 扫描仓库并输出项目健康分数
- 自动显示 Git 分支和最近一次提交
- 检查常见开源项目文件和配置
- 用中文或英文解释每个检查项
- 支持文本、Markdown、JSON 三种输出格式
- 支持低于指定分数时返回失败状态，适合 CI 使用
- 可以作为 GitHub Action 使用
- 不需要自建服务器
- 零依赖，只需要 Node.js 18 或更高版本

### 本地运行

克隆仓库后，在项目目录运行：

```bash
node ./bin/repo-doctor.js scan .
```

如果项目发布到 npm，用户可以这样运行：

```bash
npx repo-doctor scan .
```

也可以全局安装：

```bash
npm install -g repo-doctor
repo-doctor scan .
```

### 常用命令

扫描当前目录：

```bash
repo-doctor scan .
```

输出英文报告：

```bash
repo-doctor scan . --lang en
```

输出 Markdown 报告：

```bash
repo-doctor scan . --format markdown --output repo-doctor-report.md
```

低于 70 分时让命令失败：

```bash
repo-doctor scan . --fail-under 70
```

解释某个检查项：

```bash
repo-doctor explain readme
```

### 示例输出

```txt
Repo Doctor 体检报告
================
Git 分支: main
最近提交: a1b2c3d - Initial release (Repo Doctor, 2026-05-25)
得分: 85/100 (B)

[OK] README.md - 通过
  检查什么: 项目说明书
  为什么重要: README.md 是别人打开仓库后最先看的说明书。
  结果: 已找到 README.md。

[!] LICENSE - 建议
  检查什么: 告诉别人代码能不能用
  为什么重要: 没有许可证时，别人通常不能放心复制、修改或商用你的代码。
  怎么改: 新增 LICENSE 文件。新手常用 MIT License。
```

### 每次提交自动检查

Repo Doctor 不需要服务器。GitHub Actions 会在 GitHub 提供的临时运行环境里执行检查。

在你的项目中创建 `.github/workflows/repo-doctor.yml`：

```yaml
name: Repo Doctor

on:
  push:
  pull_request:

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: your-github-name/repo-doctor@v1
        with:
          path: .
          min-score: 70
          format: markdown
          lang: zh
          output-file: repo-doctor-report.md
      - name: Add report to job summary
        run: cat repo-doctor-report.md >> "$GITHUB_STEP_SUMMARY"
```

启用后，每次 `push` 或提交 PR，GitHub 都会自动运行 Repo Doctor。如果分数低于 `min-score`，检查会失败。

如果还没有把 Repo Doctor 发布成 GitHub Action，可以先在本仓库里直接运行脚本：

```yaml
name: Repo Doctor

on:
  push:
  pull_request:

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: node ./bin/repo-doctor.js scan . --fail-under 70
```

### 检查项说明

| 检查项 | 中文说明 | English |
| --- | --- | --- |
| `README.md` | 项目说明书，告诉别人项目做什么、怎么安装、怎么运行 | Project guide that explains what the project does and how to use it |
| README 安装说明 | 降低用户第一次运行项目的难度 | Helps users install the project correctly |
| README 使用示例 | 让别人快速看到工具真实效果 | Shows real examples and expected usage |
| `LICENSE` | 说明别人能否使用、修改、分发你的代码 | Explains how others may use, modify, and distribute the code |
| `.gitignore` | 避免上传依赖、缓存、构建产物、`.env` 等本地文件 | Prevents local files, dependencies, caches, and secrets from being committed |
| `package.json` | Node.js 项目的身份信息，包含名称、版本、脚本、许可证 | Metadata for Node.js projects, including name, version, scripts, and license |
| CLI 入口 | 让命令行工具可以通过 `npx` 或全局安装运行 | Allows the command to run through `npx` or global installation |
| 测试命令 | 让别人知道如何验证项目没有坏 | Shows how to verify that the project still works |
| 测试文件 | 自动验证核心功能，方便后续维护 | Automatically verifies core behavior |
| GitHub Actions | 每次提交后自动运行测试或扫描 | Runs checks automatically after pushes or pull requests |
| `.env.example` | 说明需要哪些环境变量，但不泄露真实密钥 | Documents required environment variables without leaking real secrets |
| 依赖锁文件 | 固定依赖版本，减少环境不一致问题 | Locks dependency versions for reproducible installs |
| `CONTRIBUTING.md` | 告诉别人怎么提 issue、怎么开 PR、怎么跑测试 | Explains how people can contribute |
| `CHANGELOG.md` | 记录每个版本新增、修复和破坏性变更 | Records changes between releases |
| 密钥与隐私 | 避免把真实密码、私钥、token 上传到 GitHub | Prevents passwords, private keys, and tokens from being committed |
| 源码结构 | 让别人容易找到核心代码 | Helps others find and understand the main source code |

### 开发

运行扫描：

```bash
node ./bin/repo-doctor.js scan .
```

运行测试：

```bash
node --test
```

查看帮助：

```bash
node ./bin/repo-doctor.js help
```

## English Guide

### What is Repo Doctor

Repo Doctor is a repository health-check CLI for GitHub projects. It scans a repository, gives it a score, and explains whether the project is ready to be shared as open source.

It checks common project essentials such as `README.md`, `LICENSE`, `.gitignore`, tests, GitHub Actions, `.env.example`, and more.

Repo Doctor is useful for beginners who want to make their projects look more professional, and for maintainers who want automatic checks on every push or pull request.

### Features

- Scan a repository and generate a health score
- Show the Git branch and latest commit automatically
- Check common open source project files and configuration
- Explain what each item does, why it matters, and how to fix it
- Output reports in text, Markdown, or JSON
- Support Chinese and English reports
- Fail CI when the score is below a configured threshold
- Run as a GitHub Action
- No server required
- Zero dependencies, Node.js 18 or newer required

### Local Usage

After cloning the repository, run:

```bash
node ./bin/repo-doctor.js scan .
```

After the package is published to npm, users can run:

```bash
npx repo-doctor scan .
```

Or install it globally:

```bash
npm install -g repo-doctor
repo-doctor scan .
```

### Common Commands

Scan the current directory:

```bash
repo-doctor scan .
```

Generate an English report:

```bash
repo-doctor scan . --lang en
```

Generate a Markdown report:

```bash
repo-doctor scan . --format markdown --output repo-doctor-report.md
```

Fail when the score is below 70:

```bash
repo-doctor scan . --fail-under 70
```

Explain a specific check:

```bash
repo-doctor explain readme --lang en
```

### Example Output

```txt
Repo Doctor Report
==================
Git branch: main
Latest commit: a1b2c3d - Initial release (Repo Doctor, 2026-05-25)
Score: 85/100 (B)

[OK] README.md - Pass
  What it checks: Project guide
  Why it matters: README.md is the first guide people read when they open a repository.
  Result: Found README.md.

[!] LICENSE - Warn
  What it checks: Tell others whether they can use the code
  Why it matters: Without a license, people usually cannot safely copy, modify, or use your code commercially.
  How to fix: Add a LICENSE file. MIT is a common beginner-friendly choice.
```

### Run on Every Push or Pull Request

Repo Doctor does not need a server. GitHub Actions runs it inside GitHub's temporary CI environment.

Create `.github/workflows/repo-doctor.yml` in your repository:

```yaml
name: Repo Doctor

on:
  push:
  pull_request:

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: your-github-name/repo-doctor@v1
        with:
          path: .
          min-score: 70
          format: markdown
          lang: en
          output-file: repo-doctor-report.md
      - name: Add report to job summary
        run: cat repo-doctor-report.md >> "$GITHUB_STEP_SUMMARY"
```

After this is enabled, Repo Doctor will run automatically on every `push` and `pull_request`. If the score is below `min-score`, the check fails.

If the GitHub Action has not been published yet, you can run the local script directly in this repository:

```yaml
name: Repo Doctor

on:
  push:
  pull_request:

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: node ./bin/repo-doctor.js scan . --fail-under 70
```

### Development

Run a scan:

```bash
node ./bin/repo-doctor.js scan .
```

Run tests:

```bash
node --test
```

Show help:

```bash
node ./bin/repo-doctor.js help
```

## Roadmap

- Generate an HTML report
- Support a `.repo-doctor.json` configuration file
- Add pull request comments with the health report
- Support more project types, including Python, Go, Rust, and Java
- Suggest automatic README improvements

## License

MIT
