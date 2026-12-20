// PostToolUse: after Claude edits a supabase/*.sql file, rerun the database security test.
// Exit 2 feeds the failures back to Claude.
import { spawnSync } from "node:child_process";
import path from "node:path";

let input = "";
for await (const chunk of process.stdin) input += chunk;
const file = JSON.parse(input || "{}").tool_input?.file_path ?? "";
if (!/[\\/]supabase[\\/](.+[\\/])?[^\\/]+\.sql$/i.test(file)) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const run = spawnSync(process.execPath, [path.join(root, "Curator/supabase/tests/db-test.mjs"), "--quiet"], {
  cwd: path.join(root, "Curator"),
  encoding: "utf8"
});
if (run.status === 0) process.exit(0);

process.stderr.write(`Database test failed after editing ${path.basename(file)}:\n${run.stdout}${run.stderr}`);
process.exit(2);
