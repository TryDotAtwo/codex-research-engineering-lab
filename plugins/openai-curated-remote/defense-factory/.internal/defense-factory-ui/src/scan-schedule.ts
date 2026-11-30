type Frequency = "daily" | "weekdays" | "weekly" | "custom";
export type SchedulePreset = {
  frequency: Frequency;
  time: string;
  day: string;
};

export function schedulePreset(cron: string): SchedulePreset {
  // Recognize only the expressions this picker produces; leave all others custom.
  const match = /^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-6])$/.exec(cron);
  if (!match || Number(match[1]) > 59 || Number(match[2]) > 23) {
    return { frequency: "custom", time: "09:00", day: "1" };
  }
  return {
    frequency:
      match[3] === "*" ? "daily" : match[3] === "1-5" ? "weekdays" : "weekly",
    time: `${match[2].padStart(2, "0")}:${match[1].padStart(2, "0")}`,
    day: match[3] === "*" || match[3] === "1-5" ? "1" : match[3],
  };
}

const timeZoneLabelDate = Date.UTC(2021, 0, 1, 12);

export function formatScheduleTimeZone(
  timeZone: string | undefined,
  locale: string,
): string {
  if (!timeZone || timeZone === "UTC") return "UTC";
  try {
    const parts = new Intl.DateTimeFormat(locale, {
      timeZone,
      hour: "numeric",
      timeZoneName: "longGeneric",
    }).formatToParts(timeZoneLabelDate);
    return (
      parts.find((part) => part.type === "timeZoneName")?.value ?? timeZone
    );
  } catch {
    return timeZone;
  }
}
