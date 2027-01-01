export type CatalogOption = { value: string; label: string };

export type CatalogEntry = {
  key: string;
  name: string;
  description: string;
  kind: "toggle" | "choice" | "text";
  options?: CatalogOption[];
  trueValue?: string;
  falseValue?: string;
  /** Mostly Latin text, such as an email address, so it reads left to right. */
  ltr?: boolean;
};

export const SETTING_CATALOG: CatalogEntry[] = [
  {
    key: "theme",
    name: "ערכת נושא",
    description: "בחירת מראה בהיר, כהה, או לפי הגדרת המכשיר.",
    kind: "choice",
    options: [
      { value: "light", label: "בהיר" },
      { value: "dark", label: "כהה" },
      { value: "system", label: "לפי המערכת" },
    ],
  },
  {
    key: "email_sender",
    name: "כתובת שולח להתראות",
    description: "כתובת הדואר שמופיעה על התראות המחסן היוצאות.",
    kind: "text",
    ltr: true,
  },
  {
    key: "notify_email",
    name: "התראות בדואר",
    description: "שליחת התראות מחסן בדואר. בלי פרטי SMTP או Resend ההודעה נרשמת כהדמיה.",
    kind: "choice",
    options: [
      { value: "1", label: "פעיל" },
      { value: "0", label: "כבוי" },
    ],
  },
  {
    key: "notify_whatsapp",
    name: "התראות בוואטסאפ",
    description: "שליחת אותן התראות לוואטסאפ. בלי אסימון WhatsApp Cloud ההודעה נרשמת כהדמיה.",
    kind: "choice",
    options: [
      { value: "1", label: "פעיל" },
      { value: "0", label: "כבוי" },
    ],
  },
  {
    key: "notify_telegram",
    name: "התראות בטלגרם",
    description: "שליחת אותן התראות לטלגרם. בלי אסימון בוט ההודעה נרשמת כהדמיה.",
    kind: "choice",
    options: [
      { value: "1", label: "פעיל" },
      { value: "0", label: "כבוי" },
    ],
  },
  {
    key: "pick_quantity_mode",
    name: "ספירת כמות בליקוט",
    description: "איך נספרות היחידות שלוקטו: סריקה של כל יחידה, או סריקה אחת של הפריט והזנת הכמות.",
    kind: "choice",
    options: [
      { value: "scan", label: "סריקה של כל יחידה" },
      { value: "manual", label: "הזנת כמות ידנית" },
    ],
  },
  {
    key: "login_password",
    name: "כניסה עם סיסמה",
    description: "כניסה עם שם משתמש או אימייל וסיסמה, בנוסף ל-Google. מנהל יוצר לכל משתמש קישור לקביעת סיסמה.",
    kind: "choice",
    options: [
      { value: "1", label: "פעיל" },
      { value: "0", label: "כבוי" },
    ],
  },
  {
    key: "login_passkey",
    name: "כניסה עם טביעת אצבע או פנים",
    description: "כניסה עם הזיהוי של המכשיר, בנוסף ל-Google. כל משתמש מוסיף את המכשיר שלו במסך כניסה ואבטחה.",
    kind: "choice",
    options: [
      { value: "1", label: "פעיל" },
      { value: "0", label: "כבוי" },
    ],
  },
  {
    key: "session_hours",
    name: "זמן מרבי עד יציאה",
    description: "אחרי הזמן הזה צריך להיכנס מחדש. זמן קצר יותר חל מיד גם על מי שכבר מחובר.",
    kind: "choice",
    options: [
      { value: "1", label: "שעה" },
      { value: "2", label: "שעתיים" },
      { value: "4", label: "4 שעות" },
      { value: "8", label: "8 שעות" },
      { value: "12", label: "12 שעות" },
      { value: "24", label: "24 שעות" },
    ],
  },
  {
    key: "onboarding_email",
    name: "הוראות הצטרפות למשתמש חדש",
    description: "שליחת דואר עם הוראות כניסה וחיבור לטלגרם, מיד כשנוצר משתמש. כשזה כבוי, אפשר לשלוח מתוך כל משתמש.",
    kind: "choice",
    options: [
      { value: "1", label: "נשלח אוטומטית" },
      { value: "0", label: "כבוי" },
    ],
  },
];

export const POLICY_CATALOG: CatalogEntry[] = [
  {
    key: "gift_oos_policy",
    name: "מתנה חסרה במלאי",
    description: "מה עושים כשמוצר המתנה במבצע אזל בזמן קליטת ההזמנה.",
    kind: "choice",
    options: [
      { value: "ship_without", label: "לשלוח בלי המתנה" },
      { value: "wait", label: "להמתין למלאי" },
      { value: "substitute", label: "להחליף במתנה אחרת" },
    ],
  },
  {
    key: "gift_after_cancel",
    name: "מתנה אחרי ביטול",
    description: "מה קורה לשורת המתנה כשההזמנה מבוטלת.",
    kind: "choice",
    options: [
      { value: "keep", label: "להשאיר את המתנה" },
      { value: "remove", label: "להסיר את המתנה" },
      { value: "expect_back", label: "לצפות להחזרת המתנה" },
    ],
  },
  {
    key: "allocation_priority",
    name: "עדיפות הקצאת מלאי",
    description: "סדר הקצאת היחידות האחרונות כשכמה הזמנות ממתינות.",
    kind: "choice",
    options: [{ value: "same_day_then_earliest", label: "משלוח היום, ואחר כך ההזמנה המוקדמת" }],
  },
  {
    key: "short_pick",
    name: "חוסר בליקוט",
    description: "מה קורה להזמנה כשהמלקט מדווח על חוסר במדף.",
    kind: "choice",
    options: [
      { value: "hold", label: "להעביר להחזקה" },
      { value: "release_to_pack", label: "לשחרר לאריזה" },
      { value: "cancel", label: "לבטל את ההזמנה" },
    ],
  },
  {
    key: "reservation",
    name: "שריון מלאי",
    description: "האם הזמנה משוריינת רק כשכל הכמות זמינה.",
    kind: "choice",
    options: [{ value: "all_or_nothing", label: "הכל או כלום" }],
  },
  {
    key: "parcels_per_order",
    name: "חבילות להזמנה",
    description: "כמה חבילות מותר לשלוח על הזמנה אחת.",
    kind: "choice",
    options: [{ value: "one", label: "חבילה אחת" }],
  },
];

export const SETTINGS_ORDER_KEY = "settings_order";
export const POLICIES_ORDER_KEY = "policies_order";

const SETTING_BY_KEY = new Map(SETTING_CATALOG.map((entry) => [entry.key, entry]));
const POLICY_BY_KEY = new Map(POLICY_CATALOG.map((entry) => [entry.key, entry]));

export function catalogKeys(catalog: "settings" | "policies"): string[] {
  return (catalog === "settings" ? SETTING_CATALOG : POLICY_CATALOG).map((entry) => entry.key);
}

export function parseCatalogOrder(stored: string | null | undefined, catalog: "settings" | "policies"): string[] {
  const defaults = catalogKeys(catalog);
  const seen = new Set<string>();
  const order: string[] = [];
  for (const key of (stored ?? "").split(/[,;\n]/).map((item) => item.trim()).filter(Boolean)) {
    if (!defaults.includes(key) || seen.has(key)) continue;
    seen.add(key);
    order.push(key);
  }
  for (const key of defaults) {
    if (!seen.has(key)) order.push(key);
  }
  return order;
}

export function sortCatalogRows<T extends { key: string }>(rows: T[], order: string[]): T[] {
  const rank = new Map(order.map((key, index) => [key, index]));
  return [...rows].sort((left, right) => (rank.get(left.key) ?? 999) - (rank.get(right.key) ?? 999));
}

export function settingEntry(key: string): CatalogEntry {
  return (
    SETTING_BY_KEY.get(key) ?? {
      key,
      name: "הגדרת מערכת",
      description: "הגדרה שמורה במערכת. המפתח הפנימי אינו מוצג.",
      kind: "text",
    }
  );
}

export function policyEntry(key: string): CatalogEntry {
  return (
    POLICY_BY_KEY.get(key) ?? {
      key,
      name: "מדיניות מחסן",
      description: "כלל מחסן שמור. המפתח הפנימי אינו מוצג.",
      kind: "text",
    }
  );
}

export function presentCatalogRow(
  catalog: "settings" | "policies",
  row: { key: string; value: string },
) {
  const entry = catalog === "settings" ? settingEntry(row.key) : policyEntry(row.key);
  const option = entry.options?.find((item) => item.value === row.value);
  return {
    ...row,
    name: entry.name,
    description: entry.description,
    kind: entry.kind,
    options: entry.options ?? [],
    ltr: entry.ltr ?? false,
    displayValue: option?.label ?? row.value,
  };
}
