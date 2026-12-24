/** What a refused password needs, read from the server's own message so it always matches the live rule. */
export function weakPasswordMessage(message: string): string | null {
  if (message.includes("known to be weak")) {
    return "That password is too easy to guess. Choose a different one.";
  }

  const needs: string[] = [];
  const length = message.match(/at least (\d+) characters/);
  if (length) {
    needs.push(`${length[1]} or more characters`);
  }
  // The server lists each required set in full, separated by ", ".
  if (message.includes("abcdefghijklmnopqrstuvwxyzABC")) {
    needs.push("a letter");
  } else {
    if (message.includes("abcdefghijklmnopqrstuvwxyz")) needs.push("a lowercase letter");
    if (message.includes("ABCDEFGHIJKLMNOPQRSTUVWXYZ")) needs.push("a capital letter");
  }
  if (message.includes("0123456789")) needs.push("a number");
  if (message.includes("!@#")) needs.push("a symbol (like ! or #)");

  if (needs.length === 0) {
    return null;
  }
  const last = needs.pop();
  return `Your password needs ${needs.length ? `${needs.join(", ")} and ` : ""}${last}.`;
}
