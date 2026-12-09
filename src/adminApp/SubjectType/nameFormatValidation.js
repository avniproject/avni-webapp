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

export const normaliseNameFormats = (subjectType) => ({
  ...subjectType,
  ..._.fromPairs(NAME_FORMATS.map((property) => [property, normaliseFormat(subjectType[property])])),
});

const isPerson = (subjectType) => subjectType.type === "Person";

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

const hiddenFieldHint = (subjectType, property) => {
  if (property === "validFirstNameFormat") return null;
  if (!isPerson(subjectType)) return `${fieldLabel(subjectType, property)} fields show only when the type is Person.`;
  if (property === "validMiddleNameFormat" && !subjectType.allowMiddleName)
    return "Middle name fields show only when Allow Middle Name is on.";
  return null;
};

const isHalfFilled = (format) => !_.isNil(format) && _.isNil(format.regex) !== _.isNil(format.descriptionKey);

// Expects a subject type already passed through normaliseNameFormats.
export const halfFilledNameFormatError = (subjectType) => {
  const halfFilled = NAME_FORMATS.filter((property) => isHalfFilled(subjectType[property]));
  if (halfFilled.length === 0) return "";
  const fields = halfFilled.map((property) => fieldLabel(subjectType, property)).join(", ");
  const hints = _.compact(halfFilled.map((property) => hiddenFieldHint(subjectType, property)));
  return _.compact([
    `Name validation under Advanced settings has only one of its two values for: ${fields}.`,
    "Fill in both the regex and the description key, or clear both. The mobile app cannot sync this subject type otherwise.",
    ...hints,
  ]).join(" ");
};
