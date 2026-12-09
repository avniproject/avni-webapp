import _ from "lodash";

// The mobile app stores a name format only when both its regex and its
// description key are present; one without the other fails every user's sync
// (avniproject/avni-webapp#1865). Both-blank is saved as no format at all.
const NAME_FORMATS = ["validFirstNameFormat", "validMiddleNameFormat", "validLastNameFormat"];

const blankToNull = (value) => (_.isString(value) && value.trim() !== "" ? value : null);

const normaliseFormat = (format) => {
  if (_.isNil(format)) return null;
  const regex = blankToNull(format.regex);
  const descriptionKey = blankToNull(format.descriptionKey);
  if (regex === null && descriptionKey === null) return null;
  return { ...format, regex, descriptionKey };
};

const isPerson = (subjectType) => subjectType.type === "Person";

const isHalfFilled = (format) => !_.isNil(format) && _.isNil(format.regex) !== _.isNil(format.descriptionKey);

// Matches what the screen shows (AdvancedSettings) and what the mobile app
// checks (Individual.validate in avni-models): middle name only for a Person
// with Allow Middle Name on, last name only for a Person.
const isShown = (subjectType, property) => {
  if (property === "validFirstNameFormat") return true;
  if (!isPerson(subjectType)) return false;
  return property !== "validMiddleNameFormat" || !!subjectType.allowMiddleName;
};

// A half-filled format on a hidden field is never used by the mobile app and
// only fails its sync, and the admin cannot see it to fix it, so it is cleared.
const normaliseNameFormat = (subjectType, property) => {
  const format = normaliseFormat(subjectType[property]);
  return isHalfFilled(format) && !isShown(subjectType, property) ? null : format;
};

export const normaliseNameFormats = (subjectType) => ({
  ...subjectType,
  ..._.fromPairs(NAME_FORMATS.map((property) => [property, normaliseNameFormat(subjectType, property)])),
});

const fieldLabel = (subjectType, property) => {
  switch (property) {
    case "validFirstNameFormat":
      return isPerson(subjectType) ? "First name" : "Name";
    case "validMiddleNameFormat":
      return "Middle name";
    default:
      return "Last name";
  }
};

// Expects a subject type already passed through normaliseNameFormats, so only
// fields the screen shows can still be half filled.
export const halfFilledNameFormatError = (subjectType) => {
  const halfFilled = NAME_FORMATS.filter((property) => isHalfFilled(subjectType[property]));
  if (halfFilled.length === 0) return "";
  const fields = halfFilled.map((property) => fieldLabel(subjectType, property)).join(", ");
  return [
    `Name validation under Advanced settings has only one of its two values for: ${fields}.`,
    "Fill in both the regex and the description key, or clear both. The mobile app cannot sync this subject type otherwise.",
  ].join(" ");
};
