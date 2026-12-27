import type { IconName } from "@/components/icons";

const SIGN_IN_ICON: Record<string, IconName> = {
  "tal@playsmart.local": "ceo",
  "shelly@playsmart.local": "marketing",
  "ofir@playsmart.local": "operations",
  "or@playsmart.local": "wholesale",
  "rotem@playsmart.local": "worker",
  "ben@playsmart.local": "developer",
};

/** The picture for a person on the sign-in list and on the header button. */
export function signInIcon(email?: string | null): IconName {
  if (!email) return "user";
  return SIGN_IN_ICON[email] ?? "user";
}
