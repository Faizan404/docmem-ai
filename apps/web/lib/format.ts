export function relativeDay(iso: string | null): string {
  if (!iso) return "No visits yet";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.round(days / 30);
  return months === 1 ? "1 month ago" : `${months} months ago`;
}

export function fullDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function time(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function sexLabel(sex: "female" | "male" | "other" | null): string {
  return sex === "female" ? "F" : sex === "male" ? "M" : sex === "other" ? "Other" : "";
}

/** Doctors usually go by "Dr. <first name>"; keep what they typed if it already has it. */
export function doctorName(name: string): string {
  const n = name.trim();
  if (!n) return "Doctor";
  return /^dr\.?\s/i.test(n) ? n : `Dr. ${n}`;
}
