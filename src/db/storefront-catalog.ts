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

export type StorefrontProduct = {
  sku: string;
  barcode: string;
  description: string;
  category: ShopCategoryId;
  recommendedAge: string;
  consumerPrice: string;
  storePrice: string;
  sizeClass: "small" | "large";
  giftEligible: boolean;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
};

/** Demo catalog for the storefront. Names and prices are synthetic. */
export const STOREFRONT_PRODUCTS: StorefrontProduct[] = [
  { sku: "PS-1001", barcode: "72900011001001", description: "קוביות עץ צבעוניות", category: "toddler", recommendedAge: "3+", consumerPrice: "89.90", storePrice: "45.00", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1002", barcode: "72900011002001", description: "מכונית שלט רחוק", category: "tech", recommendedAge: "8+", consumerPrice: "199.00", storePrice: "99.00", sizeClass: "large", giftEligible: false, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1003", barcode: "72900011003001", description: "פאזל 100 חלקים", category: "thinking", recommendedAge: "7+", consumerPrice: "49.90", storePrice: "25.00", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1004", barcode: "72900011004001", description: "בובת בד רכה", category: "toddler", recommendedAge: "3+", consumerPrice: "69.90", storePrice: "35.00", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1005", barcode: "72900011005001", description: "ערכת ניסויים במדעים", category: "create", recommendedAge: "5+", consumerPrice: "149.00", storePrice: "75.00", sizeClass: "large", giftEligible: false, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1006", barcode: "72900011006001", description: "כדור גומי קופצני", category: "toddler", recommendedAge: "1+", consumerPrice: "19.90", storePrice: "10.00", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1007", barcode: "72900011007001", description: "רכבת עץ עם מסילה", category: "build", recommendedAge: "6+", consumerPrice: "249.00", storePrice: "125.00", sizeClass: "large", giftEligible: false, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1008", barcode: "72900011008001", description: "משחק זיכרון חיות", category: "thinking", recommendedAge: "7+", consumerPrice: "39.90", storePrice: "20.00", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1009", barcode: "72900011009001", description: "משחק זיכרון חיות היער", category: "thinking", recommendedAge: "8+", consumerPrice: "29.90", storePrice: "14.95", sizeClass: "large", giftEligible: false, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1010", barcode: "72900011010001", description: "דומינו צורות מעץ", category: "thinking", recommendedAge: "4+", consumerPrice: "42.90", storePrice: "21.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1011", barcode: "72900011011001", description: "שחמט למתחילים", category: "thinking", recommendedAge: "5+", consumerPrice: "55.90", storePrice: "27.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1012", barcode: "72900011012001", description: "דמקה משפחתית", category: "thinking", recommendedAge: "6+", consumerPrice: "68.90", storePrice: "34.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1013", barcode: "72900011013001", description: "קלפי זוגות פירות", category: "thinking", recommendedAge: "7+", consumerPrice: "81.90", storePrice: "40.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1014", barcode: "72900011014001", description: "משחק אסטרטגיה איים", category: "thinking", recommendedAge: "8+", consumerPrice: "94.90", storePrice: "47.45", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1015", barcode: "72900011015001", description: "חידת קובייה צבעונית", category: "thinking", recommendedAge: "4+", consumerPrice: "107.90", storePrice: "53.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1016", barcode: "72900011016001", description: "מבוך חשיבה מעץ", category: "thinking", recommendedAge: "5+", consumerPrice: "120.90", storePrice: "60.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1017", barcode: "72900011017001", description: "משחק קלפים משפחתי", category: "thinking", recommendedAge: "6+", consumerPrice: "133.90", storePrice: "66.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1018", barcode: "72900011018001", description: "בינגו חיות", category: "thinking", recommendedAge: "7+", consumerPrice: "146.90", storePrice: "73.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1019", barcode: "72900011019001", description: "לוטו צבעים", category: "thinking", recommendedAge: "8+", consumerPrice: "159.90", storePrice: "79.95", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1020", barcode: "72900011020001", description: "משחק חשבון עד 20", category: "thinking", recommendedAge: "4+", consumerPrice: "172.90", storePrice: "86.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1021", barcode: "72900011021001", description: "אתגר זיכרון מספרים", category: "thinking", recommendedAge: "5+", consumerPrice: "185.90", storePrice: "92.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1022", barcode: "72900011022001", description: "קוביות סיפור", category: "thinking", recommendedAge: "6+", consumerPrice: "198.90", storePrice: "99.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1023", barcode: "72900011023001", description: "משחק תורות לילדים", category: "thinking", recommendedAge: "7+", consumerPrice: "211.90", storePrice: "105.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1024", barcode: "72900011024001", description: "קלפי רגשות", category: "thinking", recommendedAge: "8+", consumerPrice: "224.90", storePrice: "112.45", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1025", barcode: "72900011025001", description: "ערכת צבעי מים לילדים", category: "create", recommendedAge: "5+", consumerPrice: "237.90", storePrice: "118.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1026", barcode: "72900011026001", description: "חימר רך 12 צבעים", category: "create", recommendedAge: "6+", consumerPrice: "250.90", storePrice: "125.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1027", barcode: "72900011027001", description: "ערכת מדע הרי געש", category: "create", recommendedAge: "7+", consumerPrice: "263.90", storePrice: "131.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1028", barcode: "72900011028001", description: "ערכת גבישים צבעוניים", category: "create", recommendedAge: "8+", consumerPrice: "276.90", storePrice: "138.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1029", barcode: "72900011029001", description: "אוריגמי חיות", category: "create", recommendedAge: "9+", consumerPrice: "289.90", storePrice: "144.95", sizeClass: "large", giftEligible: false, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1030", barcode: "72900011030001", description: "מחברת יצירה ומדבקות", category: "create", recommendedAge: "5+", consumerPrice: "32.90", storePrice: "16.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1031", barcode: "72900011031001", description: "ערכת סבון טבעי", category: "create", recommendedAge: "6+", consumerPrice: "45.90", storePrice: "22.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1032", barcode: "72900011032001", description: "ערכת בועות ענק", category: "create", recommendedAge: "7+", consumerPrice: "58.90", storePrice: "29.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1033", barcode: "72900011033001", description: "ערכת הדפסי עלים", category: "create", recommendedAge: "8+", consumerPrice: "71.90", storePrice: "35.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1034", barcode: "72900011034001", description: "ערכת מגנטים לציור", category: "create", recommendedAge: "9+", consumerPrice: "84.90", storePrice: "42.45", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1035", barcode: "72900011035001", description: "ערכת רקמה לילדים", category: "create", recommendedAge: "5+", consumerPrice: "97.90", storePrice: "48.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1036", barcode: "72900011036001", description: "ערכת חרוזים צבעוניים", category: "create", recommendedAge: "6+", consumerPrice: "110.90", storePrice: "55.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1037", barcode: "72900011037001", description: "ערכת ניסויי מים", category: "create", recommendedAge: "7+", consumerPrice: "123.90", storePrice: "61.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1038", barcode: "72900011038001", description: "ערכת אנרגיה סולארית קטנה", category: "create", recommendedAge: "8+", consumerPrice: "136.90", storePrice: "68.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1039", barcode: "72900011039001", description: "ערכת מיקרוסקופ לילדים", category: "create", recommendedAge: "9+", consumerPrice: "149.90", storePrice: "74.95", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1040", barcode: "72900011040001", description: "ערכת טביעות אצבע", category: "create", recommendedAge: "5+", consumerPrice: "162.90", storePrice: "81.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1041", barcode: "72900011041001", description: "ערכת ציור באצבעות", category: "create", recommendedAge: "6+", consumerPrice: "175.90", storePrice: "87.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1042", barcode: "72900011042001", description: "ערכת יצירה בנייר", category: "create", recommendedAge: "7+", consumerPrice: "188.90", storePrice: "94.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1043", barcode: "72900011043001", description: "ערכת מדע אור וצל", category: "create", recommendedAge: "8+", consumerPrice: "201.90", storePrice: "100.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1044", barcode: "72900011044001", description: "ערכת בושם פרחים", category: "create", recommendedAge: "9+", consumerPrice: "214.90", storePrice: "107.45", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1045", barcode: "72900011045001", description: "ערכת הרכבה גשר מעץ", category: "build", recommendedAge: "3+", consumerPrice: "227.90", storePrice: "113.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1046", barcode: "72900011046001", description: "רובוט מתחילים עם חיישן", category: "build", recommendedAge: "5+", consumerPrice: "240.90", storePrice: "120.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1047", barcode: "72900011047001", description: "מסלול גולות בסיסי", category: "build", recommendedAge: "6+", consumerPrice: "253.90", storePrice: "126.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1048", barcode: "72900011048001", description: "קוביות בנייה 80 חלקים", category: "build", recommendedAge: "8+", consumerPrice: "266.90", storePrice: "133.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1049", barcode: "72900011049001", description: "ערכת מגנטים גיאומטריים", category: "build", recommendedAge: "9+", consumerPrice: "279.90", storePrice: "139.95", sizeClass: "large", giftEligible: false, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1050", barcode: "72900011050001", description: "מנוף הרכבה מעץ", category: "build", recommendedAge: "3+", consumerPrice: "292.90", storePrice: "146.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1051", barcode: "72900011051001", description: "ערכת גלגלי שיניים", category: "build", recommendedAge: "5+", consumerPrice: "35.90", storePrice: "17.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1052", barcode: "72900011052001", description: "רכב סולארי להרכבה", category: "build", recommendedAge: "6+", consumerPrice: "48.90", storePrice: "24.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1053", barcode: "72900011053001", description: "ערכת ברגים לילדים", category: "build", recommendedAge: "8+", consumerPrice: "61.90", storePrice: "30.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1054", barcode: "72900011054001", description: "מטוס עץ להרכבה", category: "build", recommendedAge: "9+", consumerPrice: "74.90", storePrice: "37.45", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1055", barcode: "72900011055001", description: "ערכת רובוט זחל", category: "build", recommendedAge: "3+", consumerPrice: "87.90", storePrice: "43.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1056", barcode: "72900011056001", description: "מסלול מכוניות מודולרי", category: "build", recommendedAge: "5+", consumerPrice: "100.90", storePrice: "50.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1057", barcode: "72900011057001", description: "קוביות מגנט 36 חלקים", category: "build", recommendedAge: "6+", consumerPrice: "113.90", storePrice: "56.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1058", barcode: "72900011058001", description: "ערכת מנוע קטן", category: "build", recommendedAge: "8+", consumerPrice: "126.90", storePrice: "63.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1059", barcode: "72900011059001", description: "מגדל איזון מעץ", category: "build", recommendedAge: "9+", consumerPrice: "139.90", storePrice: "69.95", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1060", barcode: "72900011060001", description: "ערכת תכנות בלי מסך", category: "build", recommendedAge: "3+", consumerPrice: "152.90", storePrice: "76.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1061", barcode: "72900011061001", description: "ערכת לוויין צעצוע", category: "build", recommendedAge: "5+", consumerPrice: "165.90", storePrice: "82.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1062", barcode: "72900011062001", description: "מנוף הידראולי לילדים", category: "build", recommendedAge: "6+", consumerPrice: "178.90", storePrice: "89.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1063", barcode: "72900011063001", description: "ערכת גשרים וקשתות", category: "build", recommendedAge: "8+", consumerPrice: "191.90", storePrice: "95.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1064", barcode: "72900011064001", description: "רובוט צייר בסיסי", category: "build", recommendedAge: "9+", consumerPrice: "204.90", storePrice: "102.45", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1065", barcode: "72900011065001", description: "קוביות רכות לתינוק", category: "toddler", recommendedAge: "0+", consumerPrice: "217.90", storePrice: "108.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1066", barcode: "72900011066001", description: "ספר בד חיות החווה", category: "toddler", recommendedAge: "1+", consumerPrice: "230.90", storePrice: "115.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1067", barcode: "72900011067001", description: "רכבת משיכה מעץ", category: "toddler", recommendedAge: "3+", consumerPrice: "243.90", storePrice: "121.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1068", barcode: "72900011068001", description: "פירמידת טבעות", category: "toddler", recommendedAge: "0+", consumerPrice: "256.90", storePrice: "128.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1069", barcode: "72900011069001", description: "לוח פעילות מעץ", category: "toddler", recommendedAge: "1+", consumerPrice: "269.90", storePrice: "134.95", sizeClass: "large", giftEligible: false, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1070", barcode: "72900011070001", description: "בובת יד ארנב", category: "toddler", recommendedAge: "3+", consumerPrice: "282.90", storePrice: "141.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1071", barcode: "72900011071001", description: "כדור תחושות", category: "toddler", recommendedAge: "0+", consumerPrice: "295.90", storePrice: "147.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1072", barcode: "72900011072001", description: "מטבח עץ קטן", category: "toddler", recommendedAge: "1+", consumerPrice: "38.90", storePrice: "19.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1073", barcode: "72900011073001", description: "עגלת הליכה מעץ", category: "toddler", recommendedAge: "3+", consumerPrice: "51.90", storePrice: "25.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1074", barcode: "72900011074001", description: "קופסת התאמת צורות", category: "toddler", recommendedAge: "0+", consumerPrice: "64.90", storePrice: "32.45", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1075", barcode: "72900011075001", description: "פאזל עץ 6 חלקים", category: "toddler", recommendedAge: "1+", consumerPrice: "77.90", storePrice: "38.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1076", barcode: "72900011076001", description: "חיות חווה מעץ", category: "toddler", recommendedAge: "3+", consumerPrice: "90.90", storePrice: "45.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1077", barcode: "72900011077001", description: "תיבת נגינה לתינוק", category: "toddler", recommendedAge: "0+", consumerPrice: "103.90", storePrice: "51.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1078", barcode: "72900011078001", description: "מראה בטיחותית לפעוט", category: "toddler", recommendedAge: "1+", consumerPrice: "116.90", storePrice: "58.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1079", barcode: "72900011079001", description: "ערכת השחלה צבעונית", category: "toddler", recommendedAge: "3+", consumerPrice: "129.90", storePrice: "64.95", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1080", barcode: "72900011080001", description: "בית בובות קטן", category: "toddler", recommendedAge: "0+", consumerPrice: "142.90", storePrice: "71.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1081", barcode: "72900011081001", description: "סירת אמבטיה רכה", category: "toddler", recommendedAge: "1+", consumerPrice: "155.90", storePrice: "77.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1082", barcode: "72900011082001", description: "כוסות השחלה", category: "toddler", recommendedAge: "3+", consumerPrice: "168.90", storePrice: "84.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1083", barcode: "72900011083001", description: "מגדל כוסות", category: "toddler", recommendedAge: "0+", consumerPrice: "181.90", storePrice: "90.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1084", barcode: "72900011084001", description: "בובת תיאטרון דוב", category: "toddler", recommendedAge: "1+", consumerPrice: "194.90", storePrice: "97.45", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1085", barcode: "72900011085001", description: "מצלמת ילדים פשוטה", category: "tech", recommendedAge: "6+", consumerPrice: "207.90", storePrice: "103.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1086", barcode: "72900011086001", description: "שעון מעורר לילדים", category: "tech", recommendedAge: "7+", consumerPrice: "220.90", storePrice: "110.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1087", barcode: "72900011087001", description: "אוזניות ילדים בעוצמה מוגבלת", category: "tech", recommendedAge: "8+", consumerPrice: "233.90", storePrice: "116.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1088", barcode: "72900011088001", description: "עט תלת ממד בסיסי", category: "tech", recommendedAge: "9+", consumerPrice: "246.90", storePrice: "123.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1089", barcode: "72900011089001", description: "רובוט מדבר קטן", category: "tech", recommendedAge: "10+", consumerPrice: "259.90", storePrice: "129.95", sizeClass: "large", giftEligible: false, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1090", barcode: "72900011090001", description: "משקפת ילדים", category: "tech", recommendedAge: "6+", consumerPrice: "272.90", storePrice: "136.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1091", barcode: "72900011091001", description: "ערכת תכנות כרטיסים", category: "tech", recommendedAge: "7+", consumerPrice: "285.90", storePrice: "142.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1092", barcode: "72900011092001", description: "רמקול סיפורים", category: "tech", recommendedAge: "8+", consumerPrice: "298.90", storePrice: "149.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1093", barcode: "72900011093001", description: "שעון חכם לילדים בלי סים", category: "tech", recommendedAge: "9+", consumerPrice: "41.90", storePrice: "20.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1094", barcode: "72900011094001", description: "מקרן כוכבים לחדר", category: "tech", recommendedAge: "10+", consumerPrice: "54.90", storePrice: "27.45", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1095", barcode: "72900011095001", description: "ערכת קוד צבעים", category: "tech", recommendedAge: "6+", consumerPrice: "67.90", storePrice: "33.95", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1096", barcode: "72900011096001", description: "מיקרופון קריוקי לילדים", category: "tech", recommendedAge: "7+", consumerPrice: "80.90", storePrice: "40.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1097", barcode: "72900011097001", description: "משחק אלקטרוני זיכרון", category: "tech", recommendedAge: "8+", consumerPrice: "93.90", storePrice: "46.95", sizeClass: "small", giftEligible: false, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1098", barcode: "72900011098001", description: "ערכת חיישן תנועה", category: "tech", recommendedAge: "9+", consumerPrice: "106.90", storePrice: "53.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" },
  { sku: "PS-1099", barcode: "72900011099001", description: "מצלמה מדפיסה לילדים", category: "tech", recommendedAge: "10+", consumerPrice: "119.90", storePrice: "59.95", sizeClass: "large", giftEligible: true, lengthCm: "40", widthCm: "25", heightCm: "18" },
  { sku: "PS-1100", barcode: "72900011100001", description: "טאבלט ציור לילדים", category: "tech", recommendedAge: "6+", consumerPrice: "132.90", storePrice: "66.45", sizeClass: "small", giftEligible: true, lengthCm: "20", widthCm: "15", heightCm: "8" }
];

export const STOREFRONT_BY_SKU = new Map(STOREFRONT_PRODUCTS.map((item) => [item.sku, item]));
