import { assert } from "chai";
import {
  categoryUsesConditions,
  conditionsSentence,
  methodSentence,
  noticeValues,
  publishedSentences,
  textOf,
  withdrawalSentence,
} from "./noticePreview";
import { contact, draft, options, publishedNotice, purpose } from "./fixtures";

// The expected sentences are those of avni-server's NoticeDocumentComposerTest, on the same wording set.
const theOptions = options();
const ASHA = { ...contact(), staffTerm: "ASHA" };
const valuesFor = (notice = draft(), theContact = ASHA) => noticeValues(notice, theOptions, theContact);
const conditionsSay = (overrides, values = valuesFor()) => textOf(conditionsSentence(purpose(overrides), theOptions, [], values));
const methodSays = (code, theContact) => textOf(methodSentence(code, purpose(), theOptions, [], valuesFor(draft(), theContact)));
const withdrawalSays = (overrides, theContact) => {
  const notice = draft(overrides);
  return textOf(withdrawalSentence(theOptions, valuesFor(notice, theContact)));
};

describe("noticePreview: conditions in the category's sentence", () => {
  it("names one condition as it is", () => {
    assert.equal(conditionsSay({ conditionCodes: ["ORAL_CANCER"] }), "We check you for early signs of: Oral cancer.");
  });

  it("joins them with or, in the order they were picked", () => {
    assert.equal(
      conditionsSay({ conditionCodes: ["ORAL_CANCER", "HYPERTENSION", "DIABETES"] }),
      "We check you for early signs of: Oral cancer, Hypertension or Diabetes.",
    );
  });

  it("joins them with and where the category says all of them apply", () => {
    assert.equal(
      conditionsSay({ categoryCode: "CHRONIC_CARE", conditionCodes: ["HYPERTENSION", "DIABETES"] }),
      "We help you manage: Hypertension and Diabetes, and check on you regularly.",
    );
    assert.equal(
      conditionsSay({ categoryCode: "CHRONIC_CARE", conditionCodes: ["HYPERTENSION", "ORAL_CANCER", "DIABETES"] }),
      "We help you manage: Hypertension, Oral cancer and Diabetes, and check on you regularly.",
    );
  });

  it("uses the set's own words when no condition is picked", () => {
    assert.equal(conditionsSay({ conditionCodes: [] }), "We check you for early signs of: health problems.");
  });

  it("prints a retired condition's own label, without the page's note about it", () => {
    assert.equal(conditionsSay({ conditionCodes: ["OLD_CONDITION"] }), "We check you for early signs of: Old condition.");
  });

  it("marks what filled the blank", () => {
    assert.deepEqual(conditionsSentence(purpose({ conditionCodes: ["DIABETES"] }), theOptions, [], valuesFor()), [
      { text: "We check you for early signs of: " },
      { text: "Diabetes", blank: "conditions", missing: false },
      { text: "." },
    ]);
  });

  it("knows which categories have the blank", () => {
    assert.isTrue(categoryUsesConditions(theOptions, "SCREENING"));
    assert.isFalse(categoryUsesConditions(theOptions, "REFERRAL_FOLLOWUP"));
    assert.isFalse(categoryUsesConditions(theOptions, null));
  });
});

describe("noticePreview: a collection method's sentence", () => {
  it("is printed as written", () => {
    assert.equal(methodSays("PHOTOS_TAKEN"), "We take photos as part of this.");
  });

  it("names field staff as the DPDP Contact does, spaces trimmed", () => {
    assert.equal(methodSays("AUTOMATIC_RISK_SCORE"), "The app works out a risk score from your answers. Your ASHA checks it.");
    assert.equal(
      methodSays("AUTOMATIC_RISK_SCORE", { ...ASHA, staffTerm: " health worker " }),
      "The app works out a risk score from your answers. Your health worker checks it.",
    );
  });

  it("shows readable words, never a raw blank, while something is not filled in", () => {
    [null, {}, { staffTerm: "  " }].forEach((theContact) =>
      assert.equal(
        methodSays("AUTOMATIC_RISK_SCORE", theContact),
        "The app works out a risk score from your answers. Your [what field staff are called] checks it.",
      ),
    );
  });

  it("lists Avni's data items, then the organisation's, with the set's separator", () => {
    const withItems = options();
    withItems.lists.collectionMethods[0].sentence = "Photos of {{dataItems}}, from {{forms}} and {{somethingNew}}.";
    const said = methodSentence(
      "PHOTOS_TAKEN",
      purpose({ dataItemCodes: ["FULL_NAME", "PHONE_NUMBER"], orgDataItemUuids: ["di1"] }),
      withItems,
      [{ uuid: "di1", name: "Ration shop visits" }],
      valuesFor(),
    );
    assert.equal(textOf(said), "Photos of Full name, Phone number, Ration shop visits, from [the applicable forms] and [something new].");
  });
});

describe("noticePreview: the withdrawal sentence", () => {
  const REST =
    " If you withdraw, we will stop collecting new information and stop the services that need it. Care you have already received is not affected.";
  const LEAD = "You can withdraw your consent at any time, and it is as easy as giving it: ";

  it("joins the channels' own phrases with or, and says what happens", () => {
    assert.equal(withdrawalSays({}), `${LEAD}tell your ASHA or call us.${REST}`);
    assert.equal(
      withdrawalSays({ withdrawalChannels: ["FIELD_WORKER", "PHONE", "EMAIL"] }),
      `${LEAD}tell your ASHA, call us or email us.${REST}`,
    );
  });

  it("keeps the channels in the order the notice holds them", () => {
    assert.equal(withdrawalSays({ withdrawalChannels: ["PHONE", "FIELD_WORKER"] }), `${LEAD}call us or tell your ASHA.${REST}`);
  });

  it("offers an always-on channel the stored notice lacks", () => {
    assert.equal(withdrawalSays({ withdrawalChannels: ["PHONE"] }), `${LEAD}tell your ASHA or call us.${REST}`);
  });

  it("uses the effect's label where the set has no phrase for it", () => {
    assert.include(withdrawalSays({ withdrawalEffect: "STOP_NEW_ONLY" }), "we will Stop collecting new information about you.");
  });

  it("does not fill a value in turn, and takes $ as it is", () => {
    const said = withdrawalSays({}, { ...ASHA, staffTerm: "$& {{org}}" });
    assert.include(said, "tell your $& {{org}} or call us");
  });

  it("has a stand-in for an effect not chosen and staff not named", () => {
    const said = withdrawalSays({ withdrawalEffect: null }, null);
    assert.include(said, "tell your [what field staff are called] or call us");
    assert.include(said, "we will [what happens when someone withdraws].");
    assert.notInclude(said, "{{");
  });
});

describe("noticePreview: the sentences of a published notice", () => {
  const live = (overrides) => draft({ status: "live", versionLabel: "2026.1.0", publishedNoticeUuid: "n1", ...overrides });
  const section = (heading, paragraphs) => ({ heading, paragraphs, items: [] });

  it("are taken from the published text as it stands", () => {
    assert.deepEqual(publishedSentences(live(), publishedNotice()), {
      purposes: {
        p1: {
          conditions: [[{ text: "We check you for early signs of: the conditions of that day." }]],
          methods: [[{ text: "We took photos, in the words of that day." }]],
        },
      },
      channels: [[{ text: "You can withdraw at any time: tell your ASHA or call us." }]],
    });
  });

  it("keep to their own purpose, with a detail and two purposes of one name", () => {
    const notice = live({
      purposes: [
        purpose({ detail: "More about it" }),
        purpose({ uuid: "p2", collectionMethodCodes: ["PHOTOS_TAKEN", "HOME_VISITS"] }),
        purpose({ uuid: "p3", collectionMethodCodes: [] }),
      ],
    });
    const name = "Screening and early detection";
    const { purposes, channels } = publishedSentences(
      notice,
      publishedNotice([
        section(name, ["A", "More about it", "Information: x.", "photo 1"]),
        section(name, ["B", "Information: y.", "photo 2", "visit 2"]),
        section(name, ["C", "Information: z."]),
      ]),
    );
    const texts = (sentences) => sentences.map(textOf);
    assert.deepEqual([texts(purposes.p1.conditions), texts(purposes.p1.methods)], [["A"], ["photo 1"]]);
    assert.deepEqual([texts(purposes.p2.conditions), texts(purposes.p2.methods)], [["B"], ["photo 2", "visit 2"]]);
    assert.deepEqual([texts(purposes.p3.conditions), texts(purposes.p3.methods)], [["C"], []]);
    assert.include(texts(channels)[0], "tell your ASHA");
  });

  it("are none at all when the published text can't be matched for certain", () => {
    const { documents, ...rest } = publishedNotice();
    const extraSection = publishedNotice();
    extraSection.documents.en.sections.push(section("New part", ["x"]));
    [
      undefined,
      rest,
      { ...publishedNotice(), uuid: "another-notice" },
      extraSection,
      publishedNotice([section("Another name", ["A", "Information.", "photo"])]),
      publishedNotice([section("Screening and early detection", ["A", "Information."])]),
      publishedNotice([section("Screening and early detection", ["A", "Information.", "photo", "extra"])]),
    ].forEach((published) => assert.isUndefined(publishedSentences(live(), published)));
    assert.isUndefined(publishedSentences(live({ purposes: [purpose({ detail: "Not in the text" })] }), publishedNotice()));
  });
});
