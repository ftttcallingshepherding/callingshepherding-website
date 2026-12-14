export function normalizeStudentNumber(value: unknown): string {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

export function isValidStudentNumber(value: string): boolean {
  return /^[A-Z0-9]{6,20}$/.test(value);
}

export function isValidPassword(value: string): boolean {
  return value.length > 0 && value.length <= 128;
}
