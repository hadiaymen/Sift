export function formatIstTimestamp(value: string | null, unavailableLabel = "Unavailable") {
  if (!value) return unavailableLabel;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value} (time unavailable)`;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? unavailableLabel
    : parsed.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST";
}
