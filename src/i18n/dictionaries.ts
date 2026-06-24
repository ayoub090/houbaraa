/**
 * Hot-swappable EN / AR dictionaries.
 *
 * Plain objects (safe to import in client or server components). English uses
 * scientific / management nomenclature; Arabic uses operational keeper-level
 * nomenclature and drives RTL via `dir`.
 */

export type Locale = "en" | "ar";

export const LOCALES: readonly Locale[] = ["en", "ar"] as const;

export const DIR: Record<Locale, "ltr" | "rtl"> = {
  en: "ltr",
  ar: "rtl",
};

export interface Dictionary {
  dir: "ltr" | "rtl";
  app: { title: string; subtitle: string };
  login: {
    heading: string;
    username: string;
    password: string;
    submit: string;
    submitting: string;
    invalid: string;
    inactive: string;
    network: string;
  };
  nav: { saisie: string; chart: string; incubation: string; lineage: string; logout: string };
  saisie: {
    title: string;
    quickEntry: string;
    quickEntryHint: string;
    operator: string;
    role: string;
    alerts: string;
  };
  alerts: {
    day10Due: string;
    day10DueDesc: string;
    weightDry: string;
    weightHumid: string;
    weightDesc: string;
    j20: string;
    j20Desc: string;
    none: string;
    egg: string;
    age: string;
    loss: string;
    action: string;
  };
  incubation: {
    title: string;
    egg: string;
    sire: string;
    laid: string;
    status: string;
    initial: string;
    d10: string;
    d20: string;
    lossD10: string;
    lossD20: string;
    save: string;
    saving: string;
    saved: string;
    optimal: string;
    dry: string;
    humid: string;
    vet: string;
    noEggs: string;
    mpRisk: string;
    unknownSire: string;
  };
}

const en: Dictionary = {
  dir: "ltr",
  app: { title: "HOUBARA SANCTUARY", subtitle: "ERP · LIMS TERMINAL" },
  login: {
    heading: "SECURE LOCAL ACCESS",
    username: "OPERATOR ID",
    password: "PASSPHRASE",
    submit: "AUTHENTICATE",
    submitting: "VERIFYING…",
    invalid: "Invalid operator ID or passphrase.",
    inactive: "Account is deactivated. Contact ADMIN.",
    network: "Local node unreachable. Retry.",
  },
  nav: {
    saisie: "SAISIE",
    chart: "BREEDING CHART",
    incubation: "INCUBATION LEDGER",
    lineage: "LINEAGE",
    logout: "LOG OUT",
  },
  saisie: {
    title: "SAISIE — OPERATIVE CONSOLE",
    quickEntry: "QUICK ENTRY",
    quickEntryHint: "Type a BIRD ring (M-A142) or EGG code (E2024-042) · Enter to commit",
    operator: "OPERATOR",
    role: "ROLE",
    alerts: "LIVE ALERT FEED",
  },
  alerts: {
    day10Due: "DAY-10 TRANSFERS DUE",
    day10DueDesc: "Eggs at or past laying + 10 days, not yet transferred.",
    weightDry: "→ DRY AREA",
    weightHumid: "→ HUMID AREA",
    weightDesc: "Day-10 weight-loss deviations (<6% dry · >9% humid).",
    j20: "J20 HATCHING WINDOW",
    j20Desc: "Eggs at or past 20 days incubation — prepare hatcher.",
    none: "No active alerts.",
    egg: "EGG",
    age: "AGE",
    loss: "LOSS%",
    action: "ACTION",
  },
  incubation: {
    title: "INCUBATION LEDGER",
    egg: "EGG CODE",
    sire: "ASSUMED SIRE",
    laid: "LAID",
    status: "STATUS",
    initial: "INIT g",
    d10: "D10 g",
    d20: "D20 g",
    lossD10: "ΔD10",
    lossD20: "ΔD20",
    save: "SAVE",
    saving: "…",
    saved: "OK",
    optimal: "OPTIMAL",
    dry: "→ DRY",
    humid: "→ HUMID",
    vet: "VET ISO",
    noEggs: "No eggs in active incubation cycles.",
    mpRisk: "MP",
    unknownSire: "—",
  },
};

const ar: Dictionary = {
  dir: "rtl",
  app: { title: "محمية الحبارى", subtitle: "نظام التشغيل · المختبر" },
  login: {
    heading: "دخول محلي آمن",
    username: "معرّف المشغّل",
    password: "كلمة المرور",
    submit: "تسجيل الدخول",
    submitting: "جارٍ التحقق…",
    invalid: "معرّف المشغّل أو كلمة المرور غير صحيحة.",
    inactive: "الحساب معطّل. راجع المسؤول.",
    network: "تعذّر الوصول إلى الخادم المحلي. أعد المحاولة.",
  },
  nav: {
    saisie: "الإدخال",
    chart: "جدول التكاثر",
    incubation: "سجل التفريخ",
    lineage: "النسب",
    logout: "خروج",
  },
  saisie: {
    title: "الإدخال — لوحة العمليات",
    quickEntry: "إدخال سريع",
    quickEntryHint: "اكتب حلقة الطائر (M-A142) أو رمز البيضة (E2024-042) · إدخال للحفظ",
    operator: "المشغّل",
    role: "الدور",
    alerts: "تنبيهات مباشرة",
  },
  alerts: {
    day10Due: "نقل اليوم العاشر المستحق",
    day10DueDesc: "بيوض بلغت أو تجاوزت الوضع + ١٠ أيام ولم تُنقل.",
    weightDry: "← منطقة جافة",
    weightHumid: "← منطقة رطبة",
    weightDesc: "انحرافات فقدان الوزن باليوم العاشر (<٦٪ جاف · >٩٪ رطب).",
    j20: "نافذة الفقس (يوم ٢٠)",
    j20Desc: "بيوض بلغت ٢٠ يومًا من التحضين — جهّز الفقّاسة.",
    none: "لا توجد تنبيهات نشطة.",
    egg: "بيضة",
    age: "العمر",
    loss: "فقد٪",
    action: "إجراء",
  },
  incubation: {
    title: "سجل التفريخ",
    egg: "رمز البيضة",
    sire: "الأب المفترض",
    laid: "تاريخ الوضع",
    status: "الحالة",
    initial: "وزن أولي",
    d10: "يوم ١٠",
    d20: "يوم ٢٠",
    lossD10: "فقد ١٠",
    lossD20: "فقد ٢٠",
    save: "حفظ",
    saving: "…",
    saved: "تم",
    optimal: "مثالي",
    dry: "← جاف",
    humid: "← رطب",
    vet: "عزل بيطري",
    noEggs: "لا توجد بيوض في دورات تفريخ نشطة.",
    mpRisk: "تعدد",
    unknownSire: "—",
  },
};

const DICTS: Record<Locale, Dictionary> = { en, ar };

export function getDictionary(locale: string | undefined): Dictionary {
  return locale === "ar" ? DICTS.ar : DICTS.en;
}

export function normalizeLocale(value: string | undefined): Locale {
  return value === "ar" ? "ar" : "en";
}
