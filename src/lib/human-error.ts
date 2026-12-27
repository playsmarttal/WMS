import { deniedText } from "@/domain/access";
import { he } from "@/i18n/he";

/** Turn API failures into a sentence a person can read. */
export function humanError(message: string) {
  const legacy = message.match(/^Role required: (\S+) \(user has ([^)]*)\)$/);
  if (legacy) {
    const allowed = legacy[1].split("|");
    const held = legacy[2].split(",").map((role) => role.trim()).filter(Boolean);
    return deniedText(allowed, held);
  }
  if (
    message.includes("Failed query") ||
    message === "Unknown error" ||
    message === "Failed" ||
    message === "Unauthorized"
  ) {
    return he.common.error;
  }
  return message;
}
