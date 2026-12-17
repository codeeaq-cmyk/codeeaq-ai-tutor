import { describe, expect, it } from "vitest";
import { formatPhone, phoneOfAccount } from "./phone";

describe("phoneOfAccount", () => {
  it("reads an Indian number from its ten digits", () => {
    expect(phoneOfAccount("9876543210@ceeq.student")).toBe("+919876543210");
  });

  it("reads another country's number, kept with its code", () => {
    // +65 9123 4567 has ten digits in all and starts with 6, like an Indian mobile.
    expect(phoneOfAccount("006591234567@ceeq.student")).toBe("+6591234567");
    expect(phoneOfAccount("0016505551234@ceeq.student")).toBe("+16505551234");
  });

  it("reads no number from an account that is not one of ours", () => {
    expect(phoneOfAccount("someone@example.com")).toBe("");
    expect(phoneOfAccount("teacher@ceeq.student")).toBe("");
    expect(phoneOfAccount("1234567890@ceeq.student")).toBe("");
    expect(phoneOfAccount(null)).toBe("");
  });
});

describe("formatPhone", () => {
  it("spaces an Indian number for reading", () => {
    expect(formatPhone("+919876543210")).toBe("+91 98765 43210");
    expect(formatPhone("+16505551234")).toBe("+16505551234");
  });
});
