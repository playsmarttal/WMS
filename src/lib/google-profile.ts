export type GoogleProfile = { email?: string; email_verified?: boolean | string };

/** The email Google vouches for, or null. An unverified address never signs in. */
export function verifiedGoogleEmail(profile: GoogleProfile | null | undefined): string | null {
  const verified = profile?.email_verified === true || profile?.email_verified === "true";
  const email = profile?.email?.trim().toLowerCase() ?? "";
  return verified && email ? email : null;
}
