/**
 * "कितने किलोमीटर में खोजें" — the buyer picks any distance from 1 km upward.
 * Pure helpers, safe on server and client.
 */

export const MIN_RADIUS_KM = 1;
/** Only a sanity cap (larger than India); the user sees no upper limit. */
export const MAX_RADIUS_KM = 5000;
export const DEFAULT_RADIUS_KM = 25;
export const QUICK_RADIUS_KM = [1, 5, 10, 25, 50, 100, 200, 500];

/** Parses a radius; null means "no distance filter". Values below 1 km become 1 km. */
export function parseRadiusKm(value: unknown): number | null {
  if (value === null || value === undefined || value === "" || value === "all") return null;
  const n = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(MAX_RADIUS_KM, Math.max(MIN_RADIUS_KM, Math.round(n * 10) / 10));
}

export function formatRadiusHi(km: number | null): string {
  if (km === null) return "सभी दूरी";
  return `${Number.isInteger(km) ? km : km.toFixed(1)} km`;
}

export function withinRadius(distanceKm: number, radiusKm: number | null): boolean {
  return radiusKm === null || distanceKm <= radiusKm;
}

/** Counts results per category label, largest first. */
export function countByCategory(items: Array<{ category: string; isWholesaler?: boolean }>, limit = 8) {
  const counts = new Map<string, number>();
  for (const it of items) {
    const label = it.isWholesaler ? "थोक विक्रेता" : (it.category || "अन्य").split("•")[0].trim() || "अन्य";
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}
