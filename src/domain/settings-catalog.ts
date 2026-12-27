export type CatalogOption = { value: string; label: string };

export type CatalogEntry = {
  key: string;
  name: string;
  description: string;
  kind: "toggle" | "choice" | "text";
  options?: CatalogOption[];
  trueValue?: string;
  falseValue?: string;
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
  },
  {
    key: "notify_email",
    name: "התראות בדואר",
    description: "שליחת התראות מחסן בדואר אלקטרוני.",
    kind: "choice",
    options: [
      { value: "1", label: "פעיל" },
      { value: "0", label: "כבוי" },
    ],
  },
  {
    key: "notify_whatsapp",
    name: "התראות בוואטסאפ",
    description: "שליחת התראות מחסן בוואטסאפ.",
    kind: "choice",
    options: [
      { value: "1", label: "פעיל" },
      { value: "0", label: "כבוי" },
    ],
  },
  {
    key: "notify_telegram",
    name: "התראות בטלגרם",
    description: "שליחת התראות מחסן בטלגרם.",
    kind: "choice",
    options: [
      { value: "1", label: "פעיל" },
      { value: "0", label: "כבוי" },
    ],
  },
  {
    key: "gift_notice_recipients",
    name: "נמעני התראת מתנה",
    description: "כתובות דואר שמקבלות התראה כשמתנה חסרה במלאי.",
    kind: "text",
  },
  {
    key: "ops_notice_recipients",
    name: "נמעני התראות תפעול",
    description: "כתובות דואר שמקבלות התראות תפעול.",
    kind: "text",
  },
  {
    key: "whatsapp_recipients",
    name: "נמעני וואטסאפ",
    description: "מספרי טלפון שמקבלים התראות וואטסאפ.",
    kind: "text",
  },
  {
    key: "telegram_chat_ids",
    name: "מזהי צ׳אט בטלגרם",
    description: "מזהי שיחה שמקבלים התראות טלגרם.",
    kind: "text",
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

const SETTING_BY_KEY = new Map(SETTING_CATALOG.map((entry) => [entry.key, entry]));
const POLICY_BY_KEY = new Map(POLICY_CATALOG.map((entry) => [entry.key, entry]));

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
    displayValue: option?.label ?? row.value,
  };
}
