export const SHOP_CATEGORIES = [
  {
    "id": "thinking",
    "label": "משחקי חשיבה וחברה"
  },
  {
    "id": "create",
    "label": "ערכות יצירה ומדע"
  },
  {
    "id": "build",
    "label": "הרכבה ורובוטיקה"
  },
  {
    "id": "toddler",
    "label": "פעוטות, עץ ודמיון"
  },
  {
    "id": "tech",
    "label": "גאדג'טים וטכנולוגיה"
  }
] as const;

export type ShopCategoryId = (typeof SHOP_CATEGORIES)[number]["id"];

