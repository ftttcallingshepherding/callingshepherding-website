import {
  isValidPassword,
  isValidStudentNumber,
  normalizeStudentNumber,
} from "./student-input.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  if (actual !== expected) {
    throw new Error(`Expected ${String(expected)}, received ${String(actual)}`);
  }
}

Deno.test("normalizes student numbers without changing invalid input types", () => {
  assertEquals(normalizeStudentNumber("  ab1234 "), "AB1234");
  assertEquals(normalizeStudentNumber(null), "");
});

Deno.test("accepts student numbers with 6 to 20 uppercase letters or digits", () => {
  assertEquals(isValidStudentNumber("AB1234"), true);
  assertEquals(isValidStudentNumber("A".repeat(20)), true);
});

Deno.test("rejects malformed and out-of-range student numbers", () => {
  assertEquals(isValidStudentNumber("ABCDE"), false);
  assertEquals(isValidStudentNumber("A".repeat(21)), false);
  assertEquals(isValidStudentNumber("AB-1234"), false);
});

Deno.test("accepts non-empty passwords up to 128 characters", () => {
  assertEquals(isValidPassword("password"), true);
  assertEquals(isValidPassword("p".repeat(128)), true);
});

Deno.test("rejects empty and overlong passwords", () => {
  assertEquals(isValidPassword(""), false);
  assertEquals(isValidPassword("p".repeat(129)), false);
});
