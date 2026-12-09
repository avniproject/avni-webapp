import { halfFilledNameFormatError, normaliseNameFormats } from "./nameFormatValidation";

const person = (formats = {}) => ({
  type: "Person",
  allowMiddleName: true,
  ...formats,
});

describe("normaliseNameFormats", () => {
  it("turns blank and whitespace-only values into null", () => {
    const result = normaliseNameFormats(person({ validFirstNameFormat: { regex: "  ", descriptionKey: "key" } }));
    expect(result.validFirstNameFormat).toEqual({
      regex: null,
      descriptionKey: "key",
    });
  });

  it("drops a format whose regex and description key are both blank", () => {
    const result = normaliseNameFormats(
      person({
        validFirstNameFormat: { regex: "", descriptionKey: null },
        validMiddleNameFormat: { regex: " ", descriptionKey: " " },
        validLastNameFormat: {},
      }),
    );
    expect(result.validFirstNameFormat).toBeNull();
    expect(result.validMiddleNameFormat).toBeNull();
    expect(result.validLastNameFormat).toBeNull();
  });

  it("keeps a fully filled format and leaves other fields alone", () => {
    const format = { regex: "^[A-Z]+$", descriptionKey: "upperOnly" };
    const subjectType = person({ name: "Individual", validLastNameFormat: format });
    const result = normaliseNameFormats(subjectType);
    expect(result.validLastNameFormat).toEqual(format);
    expect(result.name).toBe("Individual");
  });

  it("keeps a missing format missing", () => {
    const result = normaliseNameFormats(person());
    expect(result.validFirstNameFormat).toBeNull();
  });
});

const check = (subjectType) => halfFilledNameFormatError(normaliseNameFormats(subjectType));

describe("halfFilledNameFormatError", () => {
  it("passes when no format is set", () => {
    expect(check(person())).toBe("");
    expect(check(person({ validFirstNameFormat: null }))).toBe("");
  });

  it("passes when both regex and description key are filled", () => {
    expect(
      check(
        person({
          validFirstNameFormat: { regex: "^[a-z]+$", descriptionKey: "lower" },
        }),
      ),
    ).toBe("");
  });

  it("passes when both are blank, including an empty string from a bundle", () => {
    expect(check(person({ validFirstNameFormat: { regex: "", descriptionKey: null } }))).toBe("");
    expect(check(person({ validFirstNameFormat: { regex: "  ", descriptionKey: null } }))).toBe("");
  });

  it("names the field when only the regex is filled", () => {
    const error = check(person({ validFirstNameFormat: { regex: "^[a-z]+$", descriptionKey: null } }));
    expect(error).toContain("First name");
    expect(error).toContain("Advanced settings");
    expect(error).toContain("regex");
    expect(error).toContain("description key");
  });

  it("names the field when only the description key is filled", () => {
    expect(check(person({ validLastNameFormat: { regex: null, descriptionKey: "key" } }))).toContain("Last name");
  });

  it("treats a whitespace-only value next to a real one as half filled", () => {
    expect(check(person({ validFirstNameFormat: { regex: "^a$", descriptionKey: "   " } }))).toContain("First name");
  });

  it("names every half-filled field", () => {
    const error = check(
      person({
        validFirstNameFormat: { regex: "^a$", descriptionKey: null },
        validMiddleNameFormat: { regex: null, descriptionKey: "key" },
        validLastNameFormat: { regex: "^b$", descriptionKey: "key" },
      }),
    );
    expect(error).toContain("First name");
    expect(error).toContain("Middle name");
    expect(error).not.toContain("Last name");
  });

  it("labels the first name as Name when the type is not Person", () => {
    const error = check({
      type: "Individual",
      validFirstNameFormat: { regex: "^a$", descriptionKey: null },
    });
    expect(error).toMatch(/\bName\b/);
    expect(error).not.toContain("Person");
  });
});

// The mobile app checks the middle name only for a Person with Allow Middle
// Name on, and the last name only for a Person. A half-filled format on a field
// the screen hides does nothing but fail sync, so it is cleared, not blocked.
describe("half-filled formats on hidden name fields", () => {
  const halfFilled = { regex: "^a$", descriptionKey: null };
  const complete = { regex: "^a$", descriptionKey: "key" };

  it("clears a half-filled middle name format when Allow Middle Name is off", () => {
    const result = normaliseNameFormats({
      type: "Person",
      allowMiddleName: false,
      validMiddleNameFormat: halfFilled,
    });
    expect(result.validMiddleNameFormat).toBeNull();
    expect(halfFilledNameFormatError(result)).toBe("");
  });

  it("clears half-filled middle and last name formats when the type is not Person", () => {
    ["Individual", "Group", "Household", "User"].forEach((type) => {
      const result = normaliseNameFormats({
        type,
        allowMiddleName: true,
        validMiddleNameFormat: { regex: null, descriptionKey: "key" },
        validLastNameFormat: halfFilled,
      });
      expect(result.validMiddleNameFormat).toBeNull();
      expect(result.validLastNameFormat).toBeNull();
      expect(halfFilledNameFormatError(result)).toBe("");
    });
  });

  it("keeps a complete format on a hidden field", () => {
    const result = normaliseNameFormats({
      type: "Group",
      validLastNameFormat: complete,
    });
    expect(result.validLastNameFormat).toEqual(complete);
  });

  it("still blocks a half-filled first name, which every type shows", () => {
    const error = check({ type: "User", validFirstNameFormat: halfFilled });
    expect(error).toContain("Name");
  });

  it("still blocks a half-filled middle name when the field is shown", () => {
    const error = check({
      type: "Person",
      allowMiddleName: true,
      validMiddleNameFormat: halfFilled,
    });
    expect(error).toContain("Middle name");
  });
});
