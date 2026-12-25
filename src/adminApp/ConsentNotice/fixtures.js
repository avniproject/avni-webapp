// Shared test data for the Consent Notices page. Person has a programme, a general encounter and a programme
// encounter; Household has its own programme and encounter, which Person's notice must never be offered.
export const PERSON = "st-person";
export const HOUSEHOLD = "st-household";
export const VILLAGE = "st-village";

export const operationalModules = () => ({
  subjectTypes: [
    { uuid: PERSON, name: "Person", type: "Person" },
    // A second subject type that can carry consent, so the tests can move between two.
    { uuid: HOUSEHOLD, name: "Household", type: "Individual" },
    // A kind consent is never set up for; the list leaves it out and its page says why.
    { uuid: VILLAGE, name: "Village", type: "Group" },
  ],
  programs: [
    { uuid: "pg-pregnancy", name: "Pregnancy" },
    { uuid: "pg-survey", name: "Survey" },
  ],
  encounterTypes: [
    { uuid: "et-screening", name: "Screening" },
    { uuid: "et-anc", name: "ANC" },
    { uuid: "et-visit", name: "Visit" },
  ],
  formMappings: [
    { formType: "IndividualProfile", subjectTypeUUID: PERSON, formUUID: "f-person-reg", formName: "Person registration" },
    {
      formType: "ProgramEnrolment",
      subjectTypeUUID: PERSON,
      programUUID: "pg-pregnancy",
      formUUID: "f-preg-enrol",
      formName: "Pregnancy enrolment",
    },
    {
      formType: "Encounter",
      subjectTypeUUID: PERSON,
      encounterTypeUUID: "et-screening",
      formUUID: "f-screening",
      formName: "Screening form",
    },
    {
      formType: "ProgramEncounter",
      subjectTypeUUID: PERSON,
      programUUID: "pg-pregnancy",
      encounterTypeUUID: "et-anc",
      formUUID: "f-anc",
      formName: "ANC form",
    },
    { formType: "IndividualProfile", subjectTypeUUID: HOUSEHOLD, formUUID: "f-hh-reg", formName: "Household registration" },
    {
      formType: "ProgramEnrolment",
      subjectTypeUUID: HOUSEHOLD,
      programUUID: "pg-survey",
      formUUID: "f-survey",
      formName: "Survey enrolment",
    },
    { formType: "Encounter", subjectTypeUUID: HOUSEHOLD, encounterTypeUUID: "et-visit", formUUID: "f-visit", formName: "Visit form" },
  ],
});

const option = (code, label, extra = {}) => ({ code, label, retired: false, deprecatedIn: null, replacedBy: null, ...extra });

export const options = () => ({
  templateSet: { uuid: "ts1", name: "notice.v1", status: "released" },
  locale: "en",
  lists: {
    categories: [option("SCREENING", "Screening and early detection"), option("REFERRAL_FOLLOWUP", "Referral and follow-up")],
    tags: [
      option("PHOTOS_TAKEN", "Photos are taken"),
      option("OLD_TAG", "Old tag", { retired: true, deprecatedIn: "notice.v1", replacedBy: "PHOTOS_TAKEN" }),
    ],
    dataItems: [option("FULL_NAME", "Full name", { group: "IDENTITY" }), option("PHONE_NUMBER", "Phone number", { group: "CONTACT" })],
    recipientTypes: [option("HEALTH_PROVIDER", "Health care providers"), option("GOVERNMENT", "Government departments")],
    retentionTriggers: [option("LAST_VISIT", "the last visit"), option("REGISTRATION", "registration")],
    retentionUnits: [option("MONTHS", "months"), option("YEARS", "years")],
    withdrawalChannels: [
      option("FIELD_WORKER", "Tell the field worker", { alwaysOn: true }),
      option("PHONE", "Phone us", { alwaysOn: false }),
    ],
    withdrawalEffects: [
      option("STOP_NEW_AND_SERVICES", "we stop collecting new information and stop services"),
      option("STOP_NEW_ONLY", "we stop collecting new information"),
    ],
    rights: [option("ACCESS", "See your information")],
    domainSamples: [option("HEALTH", "Health"), option("EDUCATION", "Education")],
  },
});

export const contact = () => ({
  publicName: "Asha Trust",
  role: "Data protection officer",
  name: "Meera",
  phone: "9999999999",
  email: "dpo@asha.org",
  staffTerm: "health worker",
  website: "https://asha.org",
});

export const purpose = (overrides = {}) => ({
  uuid: "p1",
  name: "Screening and early detection",
  categoryCode: "SCREENING",
  detail: null,
  displayOrder: 0,
  dataItemCodes: ["FULL_NAME"],
  orgDataItemUuids: [],
  tagCodes: ["PHOTOS_TAKEN"],
  links: [{ subjectTypeUuid: PERSON, programUuid: null, encounterTypeUuid: null }],
  translations: {},
  ...overrides,
});

export const draft = (overrides = {}) => ({
  uuid: "v2",
  subjectTypeUuid: PERSON,
  status: "draft",
  versionLabel: null,
  versionOrder: 2,
  clonedFromUuid: "v1",
  templateSetUuid: "ts1",
  publishedDateTime: null,
  publishedNoticeUuid: null,
  reconsentRequired: null,
  completeLanguages: null,
  version: 3,
  domain: "HEALTH",
  headingCode: "BEFORE_WE_REGISTER_YOU",
  retentionCount: 5,
  retentionUnit: "YEARS",
  retentionTrigger: "LAST_VISIT",
  withdrawalChannels: ["FIELD_WORKER", "PHONE"],
  withdrawalEffect: "STOP_NEW_AND_SERVICES",
  replyDays: 30,
  purposes: [purpose()],
  recipients: [{ uuid: "r1", typeCode: "HEALTH_PROVIDER", names: "District hospital", purposeUuids: ["p1"], translations: {} }],
  warnings: [],
  ...overrides,
});
