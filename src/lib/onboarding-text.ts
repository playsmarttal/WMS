type Step = { link: string };

/** Numbered steps, and only those that apply to this person. */
export function onboardingText({
  name,
  email,
  address,
  password,
  telegram,
}: {
  name: string;
  email: string;
  address: string;
  password: (Step & { hours: number }) | null;
  telegram: (Step & { days: number }) | null;
}): string {
  const steps = [
    `כניסה למערכת עם חשבון Google של ${email}:\n${address}`,
    password && `אפשר להיכנס גם עם סיסמה. קביעת הסיסמה, תוך ${password.hours} שעות:\n${password.link}`,
    telegram &&
      `קבלת התראות בטלגרם: פתחו את הקישור ולחצו Start. המערכת תזהה אתכם לבד. הקישור תקף ל־${telegram.days} ימים:\n${telegram.link}`,
  ].filter(Boolean);
  return [
    `שלום ${name},`,
    "נפתח לך משתמש במערכת המחסן של PlaySmart.",
    ...steps.map((step, index) => (steps.length > 1 ? `${index + 1}. ${step}` : step)),
    "הקישורים אישיים. אין להעביר אותם הלאה.",
  ].join("\n\n");
}
