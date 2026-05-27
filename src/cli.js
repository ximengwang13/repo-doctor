import { promises as fs } from "node:fs";
import path from "node:path";
import { CHECKS, getCheckById } from "./checks.js";
import { formatReport } from "./reporters.js";
import { scanProject } from "./scanner.js";

const VERSION = "0.1.0";

export async function runCli(argv) {
  const args = argv.slice(2);
  const command = args[0] ?? "help";

  if (command === "scan") {
    await runScan(args.slice(1));
    return;
  }

  if (command === "explain") {
    runExplain(args.slice(1));
    return;
  }

  if (command === "help" || command === "--help" || command === "-h") {
    printHelp();
    return;
  }

  if (command === "version" || command === "--version" || command === "-v") {
    console.log(VERSION);
    return;
  }

  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exitCode = 1;
}

async function runScan(args) {
  const parsed = parseScanArgs(args);
  const report = await scanProject(parsed.path);
  const output = formatReport(report, { format: parsed.format, lang: parsed.lang });

  if (parsed.output) {
    await fs.mkdir(path.dirname(path.resolve(parsed.output)), { recursive: true });
    await fs.writeFile(parsed.output, `${output}\n`, "utf8");
  } else {
    console.log(output);
  }

  if (parsed.failUnder !== null && report.score < parsed.failUnder) {
    const message = parsed.lang === "en"
      ? `Repo score ${report.score} is below required minimum ${parsed.failUnder}.`
      : `项目得分 ${report.score} 低于要求的最低分 ${parsed.failUnder}。`;
    console.error(message);
    process.exitCode = 1;
  }
}

function runExplain(args) {
  const parsed = parseExplainArgs(args);
  const checks = parsed.id ? [getCheckById(parsed.id)].filter(Boolean) : CHECKS;

  if (parsed.id && checks.length === 0) {
    console.error(parsed.lang === "en" ? `Unknown check: ${parsed.id}` : `未知检查项：${parsed.id}`);
    process.exitCode = 1;
    return;
  }

  for (const check of checks) {
    console.log(`${check.id}: ${pick(check.title, parsed.lang)}`);
    console.log(`  ${parsed.lang === "en" ? "What" : "检查什么"}: ${pick(check.target, parsed.lang)}`);
    console.log(`  ${parsed.lang === "en" ? "Why" : "为什么重要"}: ${pick(check.why, parsed.lang)}`);
    console.log(`  ${parsed.lang === "en" ? "Fix" : "怎么改"}: ${pick(check.fix, parsed.lang)}`);
    console.log("");
  }
}

function parseScanArgs(args) {
  const parsed = {
    path: ".",
    format: "text",
    lang: "zh",
    output: null,
    failUnder: null
  };

  const positional = [];

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--format") {
      parsed.format = readValue(args, ++index, "--format");
    } else if (arg.startsWith("--format=")) {
      parsed.format = arg.slice("--format=".length);
    } else if (arg === "--lang") {
      parsed.lang = readValue(args, ++index, "--lang");
    } else if (arg.startsWith("--lang=")) {
      parsed.lang = arg.slice("--lang=".length);
    } else if (arg === "--output") {
      parsed.output = readValue(args, ++index, "--output");
    } else if (arg.startsWith("--output=")) {
      parsed.output = arg.slice("--output=".length);
    } else if (arg === "--fail-under") {
      parsed.failUnder = Number(readValue(args, ++index, "--fail-under"));
    } else if (arg.startsWith("--fail-under=")) {
      parsed.failUnder = Number(arg.slice("--fail-under=".length));
    } else if (arg === "--help" || arg === "-h") {
      printScanHelp();
      process.exit(0);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  if (positional[0]) {
    parsed.path = positional[0];
  }

  if (!["text", "markdown", "json"].includes(parsed.format)) {
    throw new Error("--format must be one of: text, markdown, json");
  }

  if (!["zh", "en"].includes(parsed.lang)) {
    throw new Error("--lang must be zh or en");
  }

  if (parsed.failUnder !== null && (!Number.isFinite(parsed.failUnder) || parsed.failUnder < 0 || parsed.failUnder > 100)) {
    throw new Error("--fail-under must be a number between 0 and 100");
  }

  return parsed;
}

function parseExplainArgs(args) {
  const parsed = { id: null, lang: "zh" };
  const positional = [];

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--lang") {
      parsed.lang = readValue(args, ++index, "--lang");
    } else if (arg.startsWith("--lang=")) {
      parsed.lang = arg.slice("--lang=".length);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  parsed.id = positional[0] ?? null;

  if (!["zh", "en"].includes(parsed.lang)) {
    throw new Error("--lang must be zh or en");
  }

  return parsed;
}

function readValue(args, index, optionName) {
  const value = args[index];
  if (!value || value.startsWith("-")) {
    throw new Error(`Missing value for ${optionName}`);
  }
  return value;
}

function pick(value, lang) {
  return value[lang] ?? value.zh ?? value.en ?? "";
}

function printHelp() {
  console.log(`repo-doctor ${VERSION}

Usage:
  repo-doctor scan [path] [--format text|markdown|json] [--lang zh|en]
  repo-doctor explain [check-id] [--lang zh|en]
  repo-doctor version

Examples:
  repo-doctor scan .
  repo-doctor scan . --format markdown --output report.md
  repo-doctor scan . --fail-under 70
  repo-doctor explain readme
`);
}

function printScanHelp() {
  console.log(`Usage:
  repo-doctor scan [path] [options]

Options:
  --format text|markdown|json  Output format. Default: text
  --lang zh|en                 Output language. Default: zh
  --output <file>              Write report to a file
  --fail-under <score>         Exit with code 1 when score is below the score
`);
}
