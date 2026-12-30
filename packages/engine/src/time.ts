export function toMonthIndex(year: number, month: number): number {
  return year * 12 + (month - 1);
}
export function fromMonthIndex(index: number): { year: number; month: number; str: string } {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return {
    year,
    month,
    str: `${year}-${String(month).padStart(2, "0")}`,
  };
}
export function parsePartialDate(value: string): { year: number; month: number | null } {
  const [yearStr, monthStr] = value.split("-");
  return {
    year: Number(yearStr),
    month: monthStr ? Number(monthStr) : null,
  };
}
export function computeAge(birthMonthIndex: number, currentMonthIndex: number): number {
  return Math.floor((currentMonthIndex - birthMonthIndex) / 12);
}
export function formatChineseMonth(monthStr: string): string {
  const [y, m] = monthStr.split("-");
  return `${y}年${Number(m)}月`;
}
