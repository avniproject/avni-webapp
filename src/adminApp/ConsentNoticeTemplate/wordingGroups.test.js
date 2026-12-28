import { assert } from "chai";
import { blankExplanations, isMissing, refusalParts, wordingSections } from "./wordingGroups";

const structure = () => ({
  categories: { SCREENING: { placeholders: ["conditions"] }, OLD_ONE: { deprecatedIn: "notice.v1" } },
  conditions: { DIABETES: {} },
  collectionMethods: { SMS: { group: "CONTACT_METHOD" }, PHOTOS: { group: "PROCESSING_METHOD" }, HOME_VISITS: { group: "CONTACT_METHOD" } },
  internalTags: { SURVEY: { group: "ACTIVITY" } },
  dataItems: { FULL_NAME: { group: "IDENTITY" } },
  recipientTypes: { GOVERNMENT: {} },
  retentionTriggers: { LAST_VISIT: {} },
  retentionUnits: { MONTHS: {}, YEARS: {} },
  withdrawalChannels: { PHONE: {} },
  withdrawalEffects: { STOP: {} },
  rights: { ACCESS: {} },
  domainSamples: { HEALTH: {} },
});
const english = (extra = {}) => ({
  locale: "en",
  content: {
    "rights.ACCESS": "Access",
    "collectionMethodGroup.CONTACT_METHOD": "How we contact you",
    "notice.opening": "{{org}} asks",
    "list.separator": ", ",
    ...extra,
  },
});
const sectionsOf = (languages = [english()], theStructure = structure()) => wordingSections(theStructure, languages);
const groupsOf = (sections) => sections.flatMap((section) => section.groups);
const group = (sections, id) => groupsOf(sections).find((candidate) => candidate.id === id);
const keysOf = (theGroup) => theGroup.parts.flatMap((part) => part.rows.map((row) => row.key));
const allKeys = (sections) => groupsOf(sections).flatMap(keysOf);

describe("wordingSections", () => {
  it("has three headings, with every list, fixed text and group name under its own", () => {
    const sections = sectionsOf([english({ "heading.YOUR_CONSENT": "Your consent" })]);
    assert.deepEqual(
      sections.map(({ title, groups }) => [title, groups.map((g) => g.title)]),
      [
        [
          "Options and their sentences",
          [
            "Purpose categories",
            "Conditions and topics",
            "Collection methods",
            "Internal tags",
            "Data items",
            "Recipients",
            "Retention start",
            "Time units",
            "Withdrawal channels",
            "Withdrawal effect",
            "Domain samples",
          ],
        ],
        ["Fixed notice text", ["Notice wording", "Headings", "Withdrawal notice", "Lists"]],
        ["Group names", ["Collection method groups", "Internal tag groups", "Data item groups"]],
      ],
    );
    groupsOf(sections).forEach(({ title, help }) => {
      assert.isAtMost(title.split(" ").length, 3, title);
      assert.isOk(help, title);
    });
  });

  it("keeps an option's name and its sentences together, also those no language has yet", () => {
    const sections = sectionsOf();
    assert.deepEqual(keysOf(group(sections, "categories")).slice(0, 2), ["categories.SCREENING", "categorySentence.SCREENING"]);
    assert.deepEqual(keysOf(group(sections, "retentionTriggers")), [
      "retentionTriggers.LAST_VISIT",
      "retentionSentence.LAST_VISIT.MONTHS",
      "retentionSentence.LAST_VISIT.YEARS",
    ]);
    assert.deepEqual(keysOf(group(sections, "withdrawalChannels")), ["withdrawalChannels.PHONE", "withdrawalChannelPhrase.PHONE"]);
    assert.deepEqual(
      group(sections, "categories").parts[0].rows.map(({ item, what, first }) => [item, what, first]),
      [
        ["Screening", "Name", true],
        ["Screening", "Sentence", false],
        ["Old one (retired)", "Name", true],
        ["Old one (retired)", "Sentence", false],
      ],
    );
    assert.equal(group(sections, "retentionTriggers").parts[0].rows[1].what, "Sentence for months");
  });

  it("calls an option by its English name, and a part of the notice by what it is the heading of", () => {
    const sections = sectionsOf([english({ "collectionMethods.SMS": "SMS" })]);
    assert.equal(group(sections, "collectionMethods").parts[0].rows[0].item, "SMS");
    const heading = group(sections, "notice").parts[0].rows.find(({ key }) => key === "notice.heading.rights");
    assert.equal(heading.item, "Rights heading");
  });

  it("puts options under their group, by the group's own name or its code in plain words", () => {
    assert.deepEqual(
      group(sectionsOf(), "collectionMethods").parts.map((part) => [part.heading, part.rows.filter((r) => r.first).map((r) => r.item)]),
      [
        ["How we contact you", ["Sms", "Home visits"]],
        ["Processing method", ["Photos"]],
      ],
    );
  });

  it("shows every key once, unknown ones and ones for options no longer in the structure included", () => {
    const extra = {
      "categorySentence.GONE": "x",
      "retentionSentence.GONE.WEEKS": "x",
      "dataItems.GONE": "x",
      "brandNew.thing": "x",
      loose: "x",
      "notice.rights.extra": "x",
    };
    const languages = [english(extra), { locale: "hi_IN", content: { "onlyHindi.key": "x" } }];
    const keys = allKeys(sectionsOf(languages));
    assert.equal(new Set(keys).size, keys.length);
    [...Object.keys(languages[0].content), "onlyHindi.key"]
      .filter((key) => key !== "rights.ACCESS")
      .forEach((key) => assert.include(keys, key));
    // rights.ACCESS is missing in Hindi, so the Rights list is there after all.
    assert.include(keys, "rights.ACCESS");
    const fixed = sectionsOf(languages)[1].groups.map((g) => g.title);
    assert.includeMembers(fixed, ["Brand new", "Other wording"]);
  });

  it("offers texts a release needs that no language has yet", () => {
    const keys = allKeys(sectionsOf());
    ["notice.withdrawal", "withdrawalNotice.stops", "list.join.or", "dataItemGroup.IDENTITY"].forEach((key) => assert.include(keys, key));
  });
});

describe("the Rights list", () => {
  const hasRights = (languages) => !!group(sectionsOf(languages), "rights");

  it("is hidden while every language has it complete", () => {
    assert.isFalse(hasRights([english(), { locale: "hi_IN", content: { "rights.ACCESS": "अधिकार" } }]));
  });

  it("shows while a text is missing in any language, or has a blank that would stop the release", () => {
    assert.isTrue(hasRights([english({ "rights.ACCESS": " " })]));
    assert.isTrue(hasRights([english(), { locale: "hi_IN", content: {} }]));
    assert.isTrue(hasRights([english({ "rights.ACCESS": "Ask {{org}}" })]));
    assert.isTrue(hasRights([english(), { locale: "hi_IN", content: { "rights.ACCESS": "x", "rights.OTHER": "y" } }]));
  });
});

describe("isMissing", () => {
  const row = (id, key, languages) =>
    group(sectionsOf(languages), id)
      .parts.flatMap((p) => p.rows)
      .find((r) => r.key === key);

  it("is true for a blank text a release needs, and false for an optional one no language has", () => {
    const phrase = "withdrawalEffectPhrase.STOP";
    assert.isTrue(isMissing(row("categories", "categorySentence.SCREENING"), {}));
    assert.isFalse(isMissing(row("withdrawalEffects", phrase), {}));
    assert.isTrue(isMissing(row("withdrawalEffects", phrase, [english({ [phrase]: "stop" })]), {}));
  });

  it("lets the separator be only a space", () => {
    const separator = row("list", "list.separator");
    assert.isFalse(isMissing(separator, { "list.separator": " " }));
    assert.isTrue(isMissing(separator, { "list.separator": "" }));
  });
});

describe("blankExplanations", () => {
  const NOTICE = ["staff", "channels"];

  it("says what fills each blank, once each", () => {
    assert.deepEqual(blankExplanations("Your {{staff}} or {{channels}}, {{staff}}", NOTICE), [
      { blank: "{{staff}}", from: "what field staff are called, from the DPDP Contact" },
      { blank: "{{channels}}", from: "the contact channels ticked on the notice page" },
    ]);
    assert.deepEqual(blankExplanations("No blanks", NOTICE), []);
  });

  it("says so when Avni can't fill a blank", () => {
    assert.deepEqual(blankExplanations("{{funderBudget}}", NOTICE), [
      { blank: "{{funderBudget}}", from: "nothing. Avni doesn't know this blank, so the set can't be released" },
    ]);
  });
});

describe("the blanks each text can hold", () => {
  const explained = (id, key, text, languages) => {
    const row = group(sectionsOf(languages), id)
      .parts.flatMap((p) => p.rows)
      .find((r) => r.key === key);
    return blankExplanations(text, row.blanks).map(({ from }) => from.startsWith("nothing"));
  };

  it("follows the server: conditions only in a category's sentence, none in a name or a heading", () => {
    assert.deepEqual(explained("categories", "categorySentence.SCREENING", "{{conditions}}"), [false]);
    assert.deepEqual(explained("notice", "notice.opening", "{{conditions}}"), [true]);
    assert.deepEqual(explained("notice", "notice.heading.rights", "{{org}}"), [true]);
    assert.deepEqual(explained("conditions", "conditions.DIABETES", "{{org}}"), [true]);
    assert.deepEqual(explained("notice", "notice.version", "{{label}} {{org}}"), [false, false]);
    assert.deepEqual(explained("notice", "notice.information", "{{dataItems}} {{conditions}}"), [false, true]);
    assert.deepEqual(explained("list", "list.join.or", "{{first}} {{last}}"), [false, false]);
    assert.deepEqual(explained("withdrawalEffects", "withdrawalEffects.STOP", "{{channels}}"), [false]);
  });

  it("says nothing about a known blank in a text no notice uses, and marks the text so", () => {
    const languages = [english({ "withdrawalNotice.kept": "{{unit}}" })];
    assert.deepEqual(explained("withdrawalNotice", "withdrawalNotice.kept", "{{unit}}", languages), []);
    const row = group(sectionsOf(languages), "withdrawalNotice").parts[0].rows.find((r) => r.key === "withdrawalNotice.kept");
    assert.equal(row.what, "Not used in the notice");
  });
});

describe("refusalParts", () => {
  it("lists a release's gaps by language, naming where each text is", () => {
    const parts = refusalParts(
      "Consent template set notice.v2 can't be released: English is missing; domainSamples.HEALTH uses GONE, which is not in dataItems; hi_IN has no wording for categorySentence.SCREENING; hi_IN has no wording for notice.opening; hi_IN uses {{x}} in notice.rights, which the server doesn't know how to fill; and 7 more",
    );
    assert.deepEqual(parts, {
      lead: "notice.v2 can't be released. Fix these first:",
      groups: [
        { title: "", items: ["English is missing", "domainSamples.HEALTH uses GONE, which is not in dataItems"] },
        {
          title: "Hindi",
          items: [
            "No text for Purpose categories, Screening (categorySentence.SCREENING)",
            "No text for Notice wording, Opening (notice.opening)",
            "Uses {{x}} in notice.rights, which the server doesn't know how to fill",
          ],
        },
      ],
      more: "And 7 more.",
    });
  });

  it("lists a structure's problems too, and leaves any other message alone", () => {
    assert.deepEqual(refusalParts("The structure can't be saved: a is wrong; b is wrong").groups, [
      { title: "", items: ["a is wrong", "b is wrong"] },
    ]);
    assert.isUndefined(refusalParts("Something else went wrong; sorry"));
    assert.isUndefined(refusalParts(undefined));
  });
});
