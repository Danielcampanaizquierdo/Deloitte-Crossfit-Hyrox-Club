/** Offices a member can say they work from. Stored by key; shown by label. */
export const OFFICES = [
  { key: "chamartin", label: "Torre Chamartín" },
  { key: "picasso", label: "Torre Picasso" },
  { key: "otro", label: "Otro" },
] as const;

export type OfficeKey = typeof OFFICES[number]["key"];

export const OFFICE_KEYS: ReadonlySet<string> = new Set(
  OFFICES.map((o) => o.key),
);

export function officeLabel(key?: string): string | undefined {
  return OFFICES.find((o) => o.key === key)?.label;
}
