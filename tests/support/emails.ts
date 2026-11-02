import { existsSync, readFileSync, rmSync } from "node:fs";

interface SentEmail {
  to: string;
  subject: string;
  text: string;
}

function outputFile() {
  return String(process.env.EMAIL_OUTPUT_FILE);
}

export function clearEmails() {
  rmSync(outputFile(), { force: true });
}

export function readEmails(): SentEmail[] {
  if (!existsSync(outputFile())) return [];
  return readFileSync(outputFile(), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as SentEmail);
}

export function extractLink(text: string, pattern: RegExp) {
  const match = text.match(pattern);
  if (!match) throw new Error("Link não encontrado no e-mail");
  return match[0];
}
