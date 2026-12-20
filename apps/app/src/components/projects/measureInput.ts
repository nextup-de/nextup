// What the result forms read from their fields: a typed number (a comma counts as the decimal point) and the
// impact figures a check may carry.

export const num = (s: string): number | null => {
  const n = Number(s.replace(",", ".").trim());
  return s.trim() !== "" && Number.isFinite(n) ? n : null;
};

export const IMPACT_FIELDS = [
  ["savingEurPerYear", "projects.impactSavingField"],
  ["co2KgPerYear", "projects.impactCo2Field"],
  ["energyKwhPerYear", "projects.impactEnergyField"],
  ["scrapPartsPerYear", "projects.impactScrapField"],
  ["hoursPerYear", "projects.impactHoursField"],
] as const;
