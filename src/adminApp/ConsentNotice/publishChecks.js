import { CONTACT_FIELDS } from "../components/DataProtectionContact";
import { isOffered, linkKey } from "./linkOptions";

// What stops a draft being published, checked on the screen before the dialog opens. These mirror the server's
// publish checks (avni-server#1144 and #1140), so the screen and the server agree; the server still has the last
// word, and its joined "The notice can't be published yet: …" is shown for anything these miss.
const MONTHS_PER_UNIT = { MONTHS: 1, YEARS: 12 };
const isBlank = (value) => typeof value !== "string" || value.trim() === "";
const isEmptyList = (list) => !Array.isArray(list) || list.length === 0;

export const retentionInMonths = (count, unit) => (unit in MONTHS_PER_UNIT ? count * MONTHS_PER_UNIT[unit] : null);

export const missingContactFields = (contact) =>
  CONTACT_FIELDS.filter(({ field }) => !contact || isBlank(contact[field])).map(({ label }) => label);

export const contactIsComplete = (contact) => !!contact && missingContactFields(contact).length === 0;

export const purposeTitle = (purpose, index) => (isBlank(purpose.name) ? `Purpose ${index + 1}` : `Purpose "${purpose.name.trim()}"`);

const purposeBlockers = (purpose, index, { offered, orgDataItems }) => {
  const title = purposeTitle(purpose, index);
  const blocker = (message) => ({ kind: "purpose", itemUuid: purpose.uuid, message: `${title} ${message}` });
  const found = [];
  if (isBlank(purpose.name)) found.push(blocker("needs a name"));
  if (isBlank(purpose.categoryCode)) found.push(blocker("needs a category"));
  if (isEmptyList(purpose.links)) found.push(blocker("needs at least one form it covers"));
  if (isEmptyList(purpose.dataItemCodes) && isEmptyList(purpose.orgDataItemUuids)) found.push(blocker("needs at least one data item"));
  if (orgDataItems) {
    const live = new Set(orgDataItems.map((item) => item.uuid));
    if ((purpose.orgDataItemUuids || []).some((uuid) => !live.has(uuid)))
      found.push(blocker("uses a data item of this organisation that has been voided"));
  }
  if (offered && (purpose.links || []).some((link) => !isOffered(offered, link)))
    found.push(blocker("covers a programme or encounter type that is not available for this subject type"));
  return found;
};

// Whether a recipient's type needs a name is not in the options Avni returns, so only the purpose is checked here.
const recipientBlockers = (recipient, index) =>
  isEmptyList(recipient.purposeUuids)
    ? [{ kind: "recipient", itemUuid: recipient.uuid, message: `Recipient ${index + 1} needs at least one purpose` }]
    : [];

const contactBlockers = (contact) => {
  if (!contact || CONTACT_FIELDS.every(({ field }) => isBlank(contact[field])))
    return [{ kind: "contact", message: "The data protection contact is incomplete. Fill it in on Organisation Details" }];
  const missing = missingContactFields(contact);
  return missing.length === 0 ? [] : [{ kind: "contact", message: `The data protection contact is missing: ${missing.join(", ")}` }];
};

const retentionBlockers = ({ retentionCount, retentionUnit, retentionTrigger }) => {
  const blocker = (message) => [{ kind: "retention", message }];
  if (retentionCount == null || isBlank(retentionUnit) || isBlank(retentionTrigger)) return blocker("Choose how long information is kept");
  if (!Number.isInteger(retentionCount)) return blocker("Retention must be a whole number");
  const months = retentionInMonths(retentionCount, retentionUnit);
  return months !== null && months < 12 ? blocker("Information must be kept for at least 12 months") : [];
};

const withdrawalBlockers = ({ withdrawalEffect, replyDays }) => {
  const found = [];
  if (isBlank(withdrawalEffect)) found.push({ kind: "withdrawalEffect", message: "Choose what happens when someone withdraws" });
  if (replyDays == null) found.push({ kind: "replyDays", message: "Choose how many days you take to reply" });
  else if (!Number.isInteger(replyDays) || replyDays < 1 || replyDays > 90)
    found.push({ kind: "replyDays", message: "Reply days must be from 1 to 90" });
  return found;
};

// context: {offered: linkOptions(...), orgDataItems: the organisation's live items}. Either may be left out.
export const publishBlockers = (notice, contact, context = {}) => {
  const purposes = notice.purposes || [];
  return [
    ...(purposes.length === 0 ? [{ kind: "purposes", message: "Add at least one purpose" }] : []),
    ...purposes.flatMap((purpose, index) => purposeBlockers(purpose, index, context)),
    ...(notice.recipients || []).flatMap(recipientBlockers),
    ...contactBlockers(contact),
    ...retentionBlockers(notice),
    ...withdrawalBlockers(notice),
  ];
};

// A form of the subject type that no purpose covers is worth a look, never a reason to stop.
const COVERED_BY = {
  IndividualProfile: (mapping) => `subjectType:${mapping.subjectTypeUUID}`,
  ProgramEnrolment: (mapping) => `program:${mapping.programUUID}`,
  Encounter: (mapping) => `encounterType:${mapping.encounterTypeUUID}`,
  ProgramEncounter: (mapping) => `encounterType:${mapping.encounterTypeUUID}`,
};

export const publishWarnings = (notice, operationalModules) => {
  const linked = new Set((notice.purposes || []).flatMap((purpose) => (purpose.links || []).map(linkKey)));
  const mappings = ((operationalModules && operationalModules.formMappings) || []).filter(
    (mapping) => mapping.subjectTypeUUID === notice.subjectTypeUuid && COVERED_BY[mapping.formType],
  );
  return mappings
    .filter((mapping) => !linked.has(COVERED_BY[mapping.formType](mapping)))
    .map((mapping) => ({ message: `No purpose covers the form "${mapping.formName}"` }));
};
