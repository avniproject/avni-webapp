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
    categories: [
      option("SCREENING", "Screening and early detection", { sentence: "We check you for early signs of: {{conditions}}." }),
      option("REFERRAL_FOLLOWUP", "Referral and follow-up", {
        sentence: "If you need more care, we refer you to a doctor or hospital and stay in touch to see how you are.",
      }),
      option("CHRONIC_CARE", "Ongoing care for a long-term condition", {
        sentence: "We help you manage: {{conditions}}, and check on you regularly.",
        conditionsJoin: "and",
      }),
    ],
    conditions: [
      option("ORAL_CANCER", "Oral cancer"),
      option("HYPERTENSION", "Hypertension"),
      option("DIABETES", "Diabetes"),
      option("OLD_CONDITION", "Old condition", { retired: true, deprecatedIn: "notice.v1", replacedBy: "DIABETES" }),
    ],
    collectionMethods: [
      option("PHOTOS_TAKEN", "Photos taken", {
        group: "PROCESSING_METHOD",
        groupLabel: "Processing method",
        sentence: "We take photos as part of this.",
      }),
      option("AUTOMATIC_RISK_SCORE", "Automatic risk score", {
        group: "PROCESSING_METHOD",
        groupLabel: "Processing method",
        sentence: "The app works out a risk score from your answers. Your {{staff}} checks it.",
      }),
      option("HOME_VISITS", "Home visits", {
        group: "CONTACT_METHOD",
        groupLabel: "Contact method",
        sentence: "We may visit your home about this.",
      }),
      option("OLD_METHOD", "Old method", {
        group: "CONTACT_METHOD",
        groupLabel: "Contact method",
        sentence: "An old sentence.",
        retired: true,
        deprecatedIn: "notice.v1",
        replacedBy: "HOME_VISITS",
      }),
    ],
    internalTags: [
      option("SCREENING", "Screening", { group: "ACTIVITY", groupLabel: "Activity" }),
      // A group with no name in the wording: the page shows its code in plain words.
      option("HEALTH_DATA", "Health data", { group: "SENSITIVE_DATA" }),
    ],
    dataItems: [
      option("FULL_NAME", "Full name", { group: "IDENTITY", groupLabel: "Identity" }),
      option("PHONE_NUMBER", "Phone number", { group: "CONTACT", groupLabel: "Contact" }),
    ],
    recipientTypes: [option("HEALTH_PROVIDER", "Health care providers"), option("GOVERNMENT", "Government departments")],
    retentionTriggers: [option("LAST_VISIT", "the last visit"), option("REGISTRATION", "registration")],
    retentionUnits: [option("MONTHS", "months"), option("YEARS", "years")],
    withdrawalChannels: [
      option("FIELD_WORKER", "Tell the field worker", { alwaysOn: true, phrase: "tell your {{staff}}" }),
      option("PHONE", "Phone us", { alwaysOn: false, phrase: "call us" }),
      option("EMAIL", "Email", { alwaysOn: false, phrase: "email us" }),
    ],
    withdrawalEffects: [
      option("STOP_NEW_AND_SERVICES", "Stop collecting new information and stop the services that need it", {
        phrase: "stop collecting new information and stop the services that need it",
      }),
      option("STOP_NEW_ONLY", "Stop collecting new information about you"),
    ],
    rights: [option("ACCESS", "See your information")],
    domainSamples: [option("HEALTH", "Health"), option("EDUCATION", "Education")],
  },
  wording: {
    conditionsFallback: "health problems",
    joinOr: "{{first}} or {{last}}",
    joinAnd: "{{first}} and {{last}}",
    separator: ", ",
    withdrawal:
      "You can withdraw your consent at any time, and it is as easy as giving it: {{channels}}. If you withdraw, we will {{effect}}. Care you have already received is not affected.",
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
  conditionCodes: [],
  collectionMethodCodes: ["PHOTOS_TAKEN"],
  internalTagCodes: [],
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

// What GET /web/publishedConsentNotice/live answers for the fixture's notice, published while field staff were called
// "ASHA" in the DPDP Contact.
export const publishedNotice = (purposeSections) => {
  const section = (heading, paragraphs = [], items = []) => ({ heading, paragraphs, items });
  return {
    uuid: "n1",
    versionLabel: "2026.1.0",
    status: "live",
    documents: {
      en: {
        sections: [
          section("Before we register you", ["Asha Trust is asking for your permission."]),
          section("What we collect and why"),
          ...(purposeSections || [
            section("Screening and early detection", [
              "We check you for early signs of: the conditions of that day.",
              "Information: Full name.",
              "We took photos, in the words of that day.",
            ]),
          ]),
          section("Who we share it with", ["We share your information only with:"], ["Doctors (District hospital)."]),
          section("How long we keep it", ["We keep your information for 5 years."]),
          section("Withdrawing consent", ["You can withdraw at any time: tell your ASHA or call us."]),
          section("Your rights", ["You can ask for a summary."]),
          section("Complaints", ["Contact us first."]),
          section("Contact", [], ["Asha Trust"]),
          section(null, ["Notice version 2026.1.0 · Asha Trust"]),
        ],
        withdrawalSections: [],
      },
    },
  };
};
