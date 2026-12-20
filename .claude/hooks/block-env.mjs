// PreToolUse: keep Claude out of .env files (Supabase keys). .env.example stays editable.
import path from "node:path";

let input = "";
for await (const chunk of process.stdin) input += chunk;
const name = path.basename(JSON.parse(input || "{}").tool_input?.file_path ?? "");
if (/^\.env(\..+)?$/i.test(name) && name.toLowerCase() !== ".env.example") {
  process.stderr.write(`Blocked: ${name} holds secrets. Ask the user to edit it themselves.`);
  process.exit(2);
}
