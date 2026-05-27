function pick(value, lang) {
  if (!value) {
    return "";
  }
  return value[lang] ?? value.zh ?? value.en ?? "";
}

function statusLabel(status, lang) {
  const labels = {
    pass: { zh: "通过", en: "Pass" },
    warn: { zh: "建议", en: "Warn" },
    fail: { zh: "缺失", en: "Fail" },
    skip: { zh: "跳过", en: "Skip" }
  };
  return labels[status][lang] ?? labels[status].zh;
}

function statusIcon(status) {
  return {
    pass: "[OK]",
    warn: "[!]",
    fail: "[X]",
    skip: "[-]"
  }[status];
}

export function formatReport(report, options = {}) {
  const format = options.format ?? "text";
  const lang = options.lang ?? "zh";

  if (format === "json") {
    return JSON.stringify(localizeReport(report, lang), null, 2);
  }

  if (format === "markdown") {
    return formatMarkdown(report, lang);
  }

  return formatText(report, lang);
}

export function formatText(report, lang = "zh") {
  const lines = [];
  const title = lang === "en" ? "Repo Doctor Report" : "Repo Doctor 体检报告";
  const summary = lang === "en"
    ? `${report.counts.pass} passed, ${report.counts.warn} warnings, ${report.counts.fail} failed, ${report.counts.skip} skipped`
    : `${report.counts.pass} 项通过，${report.counts.warn} 项建议，${report.counts.fail} 项缺失，${report.counts.skip} 项跳过`;

  lines.push(title);
  lines.push("=".repeat(title.length));
  lines.push(`${lang === "en" ? "Path" : "路径"}: ${report.root}`);
  addGitTextLines(lines, report.git, lang);
  lines.push(`${lang === "en" ? "Files scanned" : "扫描文件数"}: ${report.fileCount}`);
  lines.push(`${lang === "en" ? "Score" : "得分"}: ${report.score}/100 (${report.grade})`);
  lines.push(`${lang === "en" ? "Summary" : "摘要"}: ${summary}`);
  lines.push("");

  for (const result of report.results) {
    lines.push(`${statusIcon(result.status)} ${pick(result.title, lang)} - ${statusLabel(result.status, lang)}`);
    lines.push(`  ${lang === "en" ? "What it checks" : "检查什么"}: ${pick(result.target, lang)}`);
    lines.push(`  ${lang === "en" ? "Why it matters" : "为什么重要"}: ${pick(result.why, lang)}`);
    lines.push(`  ${lang === "en" ? "Result" : "结果"}: ${pick(result.details, lang)}`);

    if (result.status !== "pass" && result.status !== "skip") {
      lines.push(`  ${lang === "en" ? "How to fix" : "怎么改"}: ${pick(result.fix, lang)}`);
    }

    lines.push("");
  }

  return lines.join("\n").trimEnd();
}

export function formatMarkdown(report, lang = "zh") {
  const lines = [];
  const title = lang === "en" ? "Repo Doctor Report" : "Repo Doctor 体检报告";

  lines.push(`# ${title}`);
  lines.push("");
  lines.push(`- ${lang === "en" ? "Path" : "路径"}: \`${report.root}\``);
  addGitMarkdownLines(lines, report.git, lang);
  lines.push(`- ${lang === "en" ? "Files scanned" : "扫描文件数"}: ${report.fileCount}`);
  lines.push(`- ${lang === "en" ? "Score" : "得分"}: **${report.score}/100 (${report.grade})**`);
  lines.push(`- ${lang === "en" ? "Summary" : "摘要"}: ${report.counts.pass} ${lang === "en" ? "passed" : "项通过"}, ${report.counts.warn} ${lang === "en" ? "warnings" : "项建议"}, ${report.counts.fail} ${lang === "en" ? "failed" : "项缺失"}, ${report.counts.skip} ${lang === "en" ? "skipped" : "项跳过"}`);
  lines.push("");
  const headers = lang === "en"
    ? ["Status", "Check", "What it checks", "Result"]
    : ["状态", "检查项", "检查什么", "结果"];
  lines.push(`| ${headers.join(" | ")} |`);
  lines.push("| --- | --- | --- | --- |");

  for (const result of report.results) {
    lines.push(
      `| ${statusIcon(result.status)} ${statusLabel(result.status, lang)} | ${escapeTable(pick(result.title, lang))} | ${escapeTable(pick(result.target, lang))} | ${escapeTable(pick(result.details, lang))} |`
    );
  }

  lines.push("");
  lines.push(lang === "en" ? "## Details" : "## 详细解析");
  lines.push("");

  for (const result of report.results) {
    lines.push(`### ${statusIcon(result.status)} ${pick(result.title, lang)}`);
    lines.push("");
    lines.push(`- ${lang === "en" ? "Why it matters" : "为什么重要"}: ${pick(result.why, lang)}`);
    lines.push(`- ${lang === "en" ? "Result" : "结果"}: ${pick(result.details, lang)}`);

    if (result.status !== "pass" && result.status !== "skip") {
      lines.push(`- ${lang === "en" ? "How to fix" : "怎么改"}: ${pick(result.fix, lang)}`);
    }

    lines.push("");
  }

  return lines.join("\n").trimEnd();
}

function escapeTable(value) {
  return String(value).replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function localizeReport(report, lang) {
  return {
    root: report.root,
    git: report.git,
    fileCount: report.fileCount,
    score: report.score,
    grade: report.grade,
    counts: report.counts,
    results: report.results.map((result) => ({
      id: result.id,
      title: pick(result.title, lang),
      category: pick(result.category, lang),
      target: pick(result.target, lang),
      why: pick(result.why, lang),
      fix: pick(result.fix, lang),
      weight: result.weight,
      status: result.status,
      statusLabel: statusLabel(result.status, lang),
      details: pick(result.details, lang)
    }))
  };
}

function addGitTextLines(lines, git, lang) {
  if (!git) {
    return;
  }

  if (git.branch) {
    lines.push(`${lang === "en" ? "Git branch" : "Git 分支"}: ${git.branch}`);
  }

  if (git.latestCommit) {
    const commit = git.latestCommit;
    const label = lang === "en" ? "Latest commit" : "最近提交";
    lines.push(`${label}: ${commit.shortHash} - ${commit.subject} (${commit.authorName}, ${commit.date})`);
  } else {
    lines.push(lang === "en" ? "Latest commit: no commits yet" : "最近提交: 暂无提交");
  }
}

function addGitMarkdownLines(lines, git, lang) {
  if (!git) {
    return;
  }

  if (git.branch) {
    lines.push(`- ${lang === "en" ? "Git branch" : "Git 分支"}: \`${git.branch}\``);
  }

  if (git.latestCommit) {
    const commit = git.latestCommit;
    const label = lang === "en" ? "Latest commit" : "最近提交";
    lines.push(`- ${label}: \`${commit.shortHash}\` - ${escapeInline(commit.subject)} (${escapeInline(commit.authorName)}, ${commit.date})`);
  } else {
    lines.push(`- ${lang === "en" ? "Latest commit" : "最近提交"}: ${lang === "en" ? "no commits yet" : "暂无提交"}`);
  }
}

function escapeInline(value) {
  return String(value).replace(/`/g, "\\`");
}
