#!/usr/bin/env node

import { runCli } from "../src/cli.js";

runCli(process.argv).catch((error) => {
  console.error(`repo-doctor failed: ${error.message}`);
  process.exitCode = 1;
});
