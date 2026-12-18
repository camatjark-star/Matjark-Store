export function parseBannerDateTime(value: string, timezoneOffsetMinutes: number) {
  if (!value) return null;
  if (!Number.isInteger(timezoneOffsetMinutes) || Math.abs(timezoneOffsetMinutes) > 840) return new Date(Number.NaN);

  const utcWallTime = new Date(`${value}:00Z`);
  if (Number.isNaN(utcWallTime.getTime())) return utcWallTime;
  return new Date(utcWallTime.getTime() + timezoneOffsetMinutes * 60_000);
}

export function formatBannerDateTime(value: string | null, timezoneOffsetMinutes: number) {
  if (!value) return "";
  const timestamp = new Date(value).getTime() - timezoneOffsetMinutes * 60_000;
  if (!Number.isFinite(timestamp)) return "";
  return new Date(timestamp).toISOString().slice(0, 16);
}

export function parseUpdatedBannerDateTime(value: string, originalValue: string, timezoneOffsetMinutes: number) {
  if (originalValue && value === formatBannerDateTime(originalValue, timezoneOffsetMinutes)) {
    return new Date(originalValue);
  }
  return parseBannerDateTime(value, timezoneOffsetMinutes);
}
