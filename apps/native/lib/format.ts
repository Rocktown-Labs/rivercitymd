// Display helpers for the admin screens. Appointment dates are stored as
// "YYYY-MM-DD" calendar days and times as 24-hour "HH:MM"; both are shown in
// the business's local calendar, never parsed as UTC.

function parseDay(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function todayKey(offsetDays = 0) {
  const now = new Date();
  now.setDate(now.getDate() + offsetDays);
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${m}-${d}`;
}

/** "Today", "Tomorrow", "Yesterday", else "Sat, Dec 19" (with the year when it isn't this year). */
export function formatDay(dateKey?: string) {
  if (!dateKey) return "";
  if (dateKey === todayKey()) return "Today";
  if (dateKey === todayKey(1)) return "Tomorrow";
  if (dateKey === todayKey(-1)) return "Yesterday";
  const date = parseDay(dateKey);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

/** "Saturday, December 19" */
export function formatDayLong(dateKey?: string) {
  if (!dateKey) return "";
  return parseDay(dateKey).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

/** "9:00 AM" */
export function formatTime(time?: string) {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  const hour = ((h + 11) % 12) + 1;
  return `${hour}:${String(m || 0).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

/** "3h 20m", "45m" */
export function formatDuration(minutes?: number) {
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** "$325" or "$325.50" */
export function formatMoney(amount?: number) {
  const value = amount ?? 0;
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function isPastDay(dateKey?: string) {
  return Boolean(dateKey) && (dateKey as string) < todayKey();
}

export function vehicleLabel(v?: { year?: number; make?: string; model?: string } | null) {
  if (!v) return "";
  const make = v.make && v.make === v.make.toUpperCase() && v.make.length > 3
    ? v.make.charAt(0) + v.make.slice(1).toLowerCase()
    : v.make;
  return [v.year, make, v.model].filter(Boolean).join(" ");
}

/** "(501) 555-0142" for 10-digit US numbers; anything else as entered. */
export function formatPhone(phone?: string) {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return digits.length === 10 ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : phone;
}
