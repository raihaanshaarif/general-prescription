#!/usr/bin/env node

/**
 * Run TypeScript scripts with ts-node
 * Usage: node scripts/run-script.js <script-name>
 */

const { execSync } = require("child_process");
const path = require("path");

const scriptName = process.argv[2];
if (!scriptName) {
  console.error("❌ Usage: node scripts/run-script.js <script-name>");
  process.exit(1);
}

const scriptPath = path.join(__dirname, `${scriptName}.ts`);

try {
  console.log(`🚀 Running script: ${scriptName}`);
  execSync(`npx ts-node ${scriptPath}`, { stdio: "inherit" });
} catch (error) {
  console.error(`❌ Script failed: ${error}`);
  process.exit(1);
}
