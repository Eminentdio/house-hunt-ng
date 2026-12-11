export function formatNaira(kobo: number | null | undefined) {
  return "₦" + Math.round((kobo ?? 0) / 100).toLocaleString("en-NG");
}

export function koboToNaira(kobo: number) {
  return Math.round(kobo) / 100;
}

export function formatBytes(bytes: number | null | undefined) {
  if (!bytes) return "";
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function formatWhen(value: string | null) {
  if (!value) return "Not scheduled";
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
