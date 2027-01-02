import { formatWarehouseStamp } from "@/lib/warehouse-time";
import type { Overlap } from "./overlap";
import { screenNames } from "./screens";
import type { Change } from "./store";

// Not in he.ts: the bot may change that file, and must not change its own words.

const when = (at: Date | null) => {
  if (!at) return "מועד לא ידוע";
  const { date, time } = formatWarehouseStamp(at);
  return `${date} בשעה ${time}`;
};

export const HOLD_CHOICES = [
  { hours: 1, label: "שעה" },
  { hours: 4, label: "4 שעות" },
  { hours: 24, label: "יום" },
  { hours: 72, label: "3 ימים" },
] as const;

export const say = {
  off: "הבוט הזה מיועד לשינויים במראה המערכת, ועדיין לא פעיל. שאלות על מלאי, הזמנות ומכירות שואלים בבוט המחסן.",
  unknown: "אני עובד רק עם משתמשי המחסן. פתחו קודם את הקישור האישי לבוט המחסן ולחצו Start, ואז כתבו לי שוב.",
  notAllowed: "אין לכם הרשאה לבקש שינויים. מנהל המערכת יכול לתת אותה במסך המשתמשים.",
  notYours: "רק מי שביקש את השינוי יכול להמשיך איתו.",
  welcome:
    "שלום, אני עוזר לשנות את מסכי המערכת: צבעים, טקסטים, סדר וכפתורים.\n\nספרו לי מה תרצו לשנות ובאיזה מסך. אשאל שאלות, אסכם, ורק אחרי אישור אבצע. תקבלו תמונות לפני ואחרי, ותוכלו לנסות באתר הניסוי.\n\n/status: מה בתהליך ומי תופס את אתר הבדיקות\n/new: שיחה חדשה\n\nהבקשות נשמרות במקום פתוח לציבור. נא לא לכתוב פרטי לקוחות, סיסמאות או תוכניות עסקיות.",
  forgotten: "התחלנו שיחה חדשה. מה תרצו לשנות?",
  textOnly: "בינתיים אני קורא רק טקסט.",
  tooLong: "ההודעה ארוכה מדי. נסו לקצר.",
  busy: "אני עדיין עונה על ההודעה הקודמת.",
  failed: "משהו השתבש אצלי. נסו שוב בעוד רגע.",
  tooMany: "הגעתם למספר השינויים המרבי ליממה. אפשר להמשיך מחר.",
  moved: "הבקשה כבר התקדמה, ולכן הכפתור הזה לא פעיל יותר. /status מראה את המצב.",
  propose: (title: string, request: string) =>
    `${title}\n\n${request}\n\nלבצע? הבקשה תופיע ב-GitHub, שפתוח לציבור.`,
  building: "מתחיל לעבוד. זה לוקח בדרך כלל 10 עד 20 דקות, ואשלח תמונות כשיהיה מוכן.",
  dropped: "הבקשה בוטלה.",
  built: (change: Change, same: boolean) =>
    `מוכן: ${change.title}\n\n${change.summary ?? ""}${
      same ? "\n\nהתמונות לפני ואחרי זהות. כנראה שהשינוי נראה רק אחרי לחיצה, או רק עם נתונים מסוימים. כדאי לבדוק באתר הניסוי." : ""
    }`,
  overlap: (found: Overlap[]) =>
    `שימו לב, יש שינויים נוספים באותו מקום:\n${found
      .map(({ other, screens, sameParts }) => {
        const place = screens.length > 0 ? `במסך ${screenNames(screens)}` : "בחלק שמשותף לכמה מסכים";
        return `• ${other.person}: "${other.title}", ${place}${sameParts ? ". אותם חלקים משתנים בשתי הבקשות, ולכן הן עלולות להתנגש" : ""}`;
      })
      .join("\n")}\nכדאי לתאם ביניכם.`,
  retrying: "הניסיון הראשון לא עבר את הבדיקות. מנסה שוב, ומתקן לפי השגיאה.",
  buildFailed: (title: string, step: string) =>
    step === "edit"
      ? `לא הצלחתי לבצע: ${title}\n\nכנראה שהשינוי דורש מפתח, או שהבקשה רחבה מדי. אפשר לתקן את הבקשה ולנסות שוב.`
      : `לא הצלחתי לבצע: ${title}\n\nהשינוי לא עבר את הבדיקות האוטומטיות, ולכן לא עלה לשום אתר.`,
  toTrial: "מעלה לאתר הניסוי. זה לוקח כמה דקות.",
  onTrial: (url: string, live: boolean, canStage: boolean) =>
    `${live ? "השינוי באתר הניסוי:" : "השינוי נשלח לאתר הניסוי. ייתכן שיידרשו עוד כמה דקות עד שיופיע:"}\n${url}\n\nבאתר הזה מופיעים יחד כל הניסיונות של כולם.${
      canStage ? " כשהכול נראה טוב, אפשר להעביר לאתר הבדיקות." : " כשהכול נראה טוב, בקשו ממי שמורשה להעביר לאתר הבדיקות."
    }`,
  trialConflict: (others: string) =>
    `לא ניתן להציג את השינוי באתר הניסוי: הוא מתנגש עם ${others || "שינוי שכבר נכנס למערכת"}. תאמו ביניכם, ואז תקנו או בטלו אחת מהבקשות.`,
  askHours: (found: string) =>
    `${found}לכמה זמן תצטרכו את אתר הבדיקות? בזמן הזה אף אחד אחר לא יוכל להעלות אליו שינויים דרך הבוט.`,
  held: (change: Change) =>
    change.status === "staging_start"
      ? `${change.person} מעלה עכשיו את "${change.title}" לאתר הבדיקות.`
      : change.status === "staging_end"
        ? `"${change.title}" של ${change.person} יורד עכשיו מאתר הבדיקות.`
        : `אתר הבדיקות תפוס: ${change.person}, "${change.title}", עד ${when(change.stageUntil)}.`,
  queued: (held: string, place: number) => `${held}\n\nנכנסתם לתור${place > 1 ? ` (מקום ${place})` : ""}. אעלה את השינוי ואודיע כשיתפנה.`,
  toStage: "מעלה לאתר הבדיקות. זה לוקח כמה דקות.",
  onStage: (change: Change, url: string, live: boolean) =>
    `"${change.title}" ${live ? "נמצא באתר הבדיקות" : "נשלח לאתר הבדיקות, וייתכן שיידרשו עוד כמה דקות"}, והוא שמור לכם עד ${when(change.stageUntil)}:\n${url}\n\nאם לא יוחלט להשאיר אותו לגרסה, הוא יורד בסוף הזמן.`,
  stageConflict: "לא ניתן להעלות לאתר הבדיקות: השינוי מתנגש עם קוד שכבר נמצא שם. צריך לתקן את הבקשה. אתר הבדיקות פנוי לאחרים.",
  deployFailed: (title: string) => `ההעלאה של "${title}" לא הצליחה, ושום אתר לא השתנה. אפשר לנסות שוב.`,
  extended: (until: Date) => `הוארך עד ${when(until)}.`,
  waiting: (next: Change) => `אי אפשר להאריך: ${next.person} מחכה עם "${next.title}".`,
  leaving: "מוריד מאתר הבדיקות.",
  left: (title: string) => `"${title}" ירד מאתר הבדיקות.`,
  timeUp: (title: string) => `הזמן של "${title}" באתר הבדיקות הסתיים, והוא יורד עכשיו.`,
  stuck: (title: string) =>
    `לא הצלחתי להוריד את "${title}" מאתר הבדיקות, כי קוד חדש יותר תלוי בו. נדרש מפתח לפני הגרסה הבאה.`,
  kept: (title: string) => `"${title}" נשאר באתר הבדיקות ויצא עם הגרסה הבאה. אתר הבדיקות פנוי לשינוי הבא.`,
  news: (change: Change) => `${change.person} העלה לאתר הבדיקות: "${change.title}"\n\n${change.summary ?? ""}\n\nלהשאיר לגרסה הבאה?`,
  holdUse: "כתבו למשל ‎/hold 24 כדי לשמור את אתר הבדיקות ל-24 שעות, עד 168. ‎/free משחרר.",
  holdOn: (until: Date) => `אתר הבדיקות שמור לכם עד ${when(until)}. שינויים של אחרים יחכו בתור. ‎/free משחרר.`,
  freed: "אתר הבדיקות פנוי.",
  nothingHeld: "אתר הבדיקות לא שמור כרגע על שמכם.",
  status: (held: Change | null, queue: Change[], others: Change[]) =>
    [
      held ? say.held(held) : "אתר הבדיקות פנוי.",
      queue.length > 0 && `בתור:\n${queue.map((change, index) => `${index + 1}. ${change.person}: ${change.title}`).join("\n")}`,
      others.length > 0 &&
        `בתהליך:\n${others
          .map((change) => `• ${change.person}: ${change.title} (${{ building: "בעבודה", ready: "מוכן", trial: "בניסוי" }[change.status as string] ?? ""})`)
          .join("\n")}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
};
