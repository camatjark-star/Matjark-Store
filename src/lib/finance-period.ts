export type FinancePeriodKey =
  | "today"
  | "yesterday"
  | "last7"
  | "last30"
  | "current_month"
  | "previous_month"
  | "current_year"
  | "custom";

export type FinancePeriod = {
  key: FinancePeriodKey;
  fromDate: string;
  toDate: string;
  from: string;
  to: string;
  label: string;
};

const labels: Record<FinancePeriodKey, string> = {
  today: "اليوم",
  yesterday: "أمس",
  last7: "آخر 7 أيام",
  last30: "آخر 30 يوماً",
  current_month: "الشهر الحالي",
  previous_month: "الشهر السابق",
  current_year: "السنة الحالية",
  custom: "فترة مخصصة",
};

const cairoFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function dateParts(date: Date) {
  const parts = cairoFormatter.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: Number(value("year")),
    month: Number(value("month")),
    day: Number(value("day")),
    hour: Number(value("hour")),
    minute: Number(value("minute")),
    second: Number(value("second")),
  };
}

function formatDate(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function shiftDate(value: string, days: number) {
  const [year, month, day] = value.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return formatDate(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

function cairoMidnight(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const utcNoon = Date.UTC(year, month - 1, day, 12);
  const local = dateParts(new Date(utcNoon));
  const cairoAsUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
  const offset = cairoAsUtc - utcNoon;
  return new Date(Date.UTC(year, month - 1, day) - offset).toISOString();
}

function isValidDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() + 1 === month && parsed.getUTCDate() === day;
}

export function resolveFinancePeriod(
  input: { period?: string; from?: string; to?: string },
  now = new Date(),
): FinancePeriod | null {
  const todayParts = dateParts(now);
  const today = formatDate(todayParts.year, todayParts.month, todayParts.day);
  if (input.period && !(input.period in labels)) return null;
  const key: FinancePeriodKey = input.period ? input.period as FinancePeriodKey : "last30";
  let fromDate: string;
  let toDate: string;

  if (key === "custom") {
    if (!isValidDate(input.from) || !isValidDate(input.to) || input.from > input.to) return null;
    fromDate = input.from;
    toDate = input.to;
  } else if (key === "today") {
    fromDate = today;
    toDate = today;
  } else if (key === "yesterday") {
    fromDate = shiftDate(today, -1);
    toDate = fromDate;
  } else if (key === "last7") {
    fromDate = shiftDate(today, -6);
    toDate = today;
  } else if (key === "last30") {
    fromDate = shiftDate(today, -29);
    toDate = today;
  } else if (key === "current_month") {
    fromDate = formatDate(todayParts.year, todayParts.month, 1);
    toDate = today;
  } else if (key === "previous_month") {
    const previous = new Date(Date.UTC(todayParts.year, todayParts.month - 2, 1));
    const previousEnd = new Date(Date.UTC(todayParts.year, todayParts.month - 1, 0));
    fromDate = formatDate(previous.getUTCFullYear(), previous.getUTCMonth() + 1, 1);
    toDate = formatDate(previousEnd.getUTCFullYear(), previousEnd.getUTCMonth() + 1, previousEnd.getUTCDate());
  } else {
    fromDate = formatDate(todayParts.year, 1, 1);
    toDate = today;
  }

  return {
    key,
    fromDate,
    toDate,
    from: cairoMidnight(fromDate),
    to: cairoMidnight(shiftDate(toDate, 1)),
    label: labels[key],
  };
}

export function financePeriodSearch(period: FinancePeriod, page?: number) {
  const params = new URLSearchParams({ period: period.key });
  if (period.key === "custom") {
    params.set("from", period.fromDate);
    params.set("to", period.toDate);
  }
  if (page && page > 1) params.set("page", String(page));
  return params.toString();
}
