import { assert } from "chai";
import { contactIsComplete, publishBlockers, publishWarnings, retentionInMonths } from "./publishChecks";
import { linkOptions } from "./linkOptions";
import { PERSON, contact, draft, operationalModules, purpose } from "./fixtures";

const offered = linkOptions(operationalModules(), PERSON);
const ownItems = [{ uuid: "di1", name: "Ration shop visits" }];
const messages = (notice, theContact = contact(), context = { offered, orgDataItems: ownItems }) =>
  publishBlockers(notice, theContact, context).map((blocker) => blocker.message);

describe("publishBlockers", () => {
  it("lets a complete notice through", () => {
    assert.deepEqual(publishBlockers(draft(), contact(), { offered, orgDataItems: ownItems }), []);
  });

  it("needs at least one purpose", () => {
    assert.deepEqual(messages(draft({ purposes: [] })), ["Add at least one purpose"]);
  });

  it("names the purpose missing a name, a category, a form or a data item", () => {
    assert.deepEqual(messages(draft({ purposes: [purpose({ categoryCode: null })] })), [
      'Purpose "Screening and early detection" needs a category',
    ]);
    assert.deepEqual(messages(draft({ purposes: [purpose({ links: [] })] })), [
      'Purpose "Screening and early detection" needs at least one form it covers',
    ]);
    assert.deepEqual(messages(draft({ purposes: [purpose({ dataItemCodes: [], orgDataItemUuids: [] })] })), [
      'Purpose "Screening and early detection" needs at least one data item',
    ]);
    assert.deepEqual(messages(draft({ purposes: [purpose(), purpose({ uuid: "p2", name: "  " })] })), ["Purpose 2 needs a name"]);
    const [blocker] = publishBlockers(draft({ purposes: [purpose({ links: [] })] }), contact(), { offered });
    assert.equal(blocker.kind, "purpose");
    assert.equal(blocker.itemUuid, "p1");
  });

  it("accepts the organisation's own data item in place of Avni's", () => {
    assert.deepEqual(messages(draft({ purposes: [purpose({ dataItemCodes: [], orgDataItemUuids: ["di1"] })] })), []);
  });

  it("names a purpose that uses a voided data item", () => {
    assert.deepEqual(messages(draft({ purposes: [purpose({ orgDataItemUuids: ["di-gone"] })] })), [
      'Purpose "Screening and early detection" uses a data item of this organisation that has been voided',
    ]);
  });

  it("names a purpose that covers a form type no longer in use here", () => {
    const survey = { subjectTypeUuid: null, programUuid: "pg-survey", encounterTypeUuid: null };
    assert.deepEqual(messages(draft({ purposes: [purpose({ links: [survey] })] })), [
      'Purpose "Screening and early detection" covers a programme or encounter type that is not available for this subject type',
    ]);
  });

  it("needs each recipient to be for at least one purpose", () => {
    const recipient = { uuid: "r1", typeCode: "HEALTH_PROVIDER", names: "District hospital", purposeUuids: [] };
    assert.deepEqual(messages(draft({ recipients: [recipient] })), ["Recipient 1 needs at least one purpose"]);
    const [blocker] = publishBlockers(draft({ recipients: [recipient] }), contact(), { offered });
    assert.equal(blocker.kind, "recipient");
    assert.equal(blocker.itemUuid, "r1");
    assert.deepEqual(messages(draft({ recipients: [{ ...recipient, purposeUuids: ["p1"] }] })), []);
  });

  it("says the contact is incomplete, and which fields are missing", () => {
    const [none] = publishBlockers(draft(), null, { offered });
    assert.equal(none.kind, "contact");
    assert.equal(none.message, "The data protection contact is incomplete. Fill it in on Organisation Details");
    assert.deepEqual(messages(draft(), { ...contact(), website: " " }), ["The data protection contact is missing: Website"]);
  });

  it("needs retention of at least 12 whole months", () => {
    assert.deepEqual(messages(draft({ retentionCount: 11, retentionUnit: "MONTHS" })), ["Information must be kept for at least 12 months"]);
    assert.deepEqual(messages(draft({ retentionCount: 0.5, retentionUnit: "YEARS" })), ["Retention must be a whole number"]);
    assert.deepEqual(messages(draft({ retentionCount: 12, retentionUnit: "MONTHS" })), []);
    assert.deepEqual(messages(draft({ retentionCount: 1, retentionUnit: "YEARS" })), []);
    assert.deepEqual(messages(draft({ retentionTrigger: null })), ["Choose how long information is kept"]);
  });

  it("needs the withdrawal effect and reply days from 1 to 90", () => {
    assert.deepEqual(messages(draft({ withdrawalEffect: null })), ["Choose what happens when someone withdraws"]);
    assert.deepEqual(messages(draft({ replyDays: null })), ["Choose how many days you take to reply"]);
    assert.deepEqual(messages(draft({ replyDays: 0 })), ["Reply days must be from 1 to 90"]);
    assert.deepEqual(messages(draft({ replyDays: 91 })), ["Reply days must be from 1 to 90"]);
    assert.deepEqual(messages(draft({ replyDays: 1 })), []);
    assert.deepEqual(messages(draft({ replyDays: 90 })), []);
  });
});

describe("publishWarnings", () => {
  it("warns about each form of the subject type that no purpose covers, and never blocks", () => {
    const notice = draft({
      purposes: [
        purpose({
          links: [
            { subjectTypeUuid: PERSON, programUuid: null, encounterTypeUuid: null },
            { subjectTypeUuid: null, programUuid: "pg-pregnancy", encounterTypeUuid: null },
            { subjectTypeUuid: null, programUuid: null, encounterTypeUuid: "et-anc" },
          ],
        }),
      ],
    });
    assert.deepEqual(publishWarnings(notice, operationalModules()), [{ message: 'No purpose covers the form "Screening form"' }]);
    assert.deepEqual(publishBlockers(notice, contact(), { offered, orgDataItems: ownItems }), []);
  });
});

describe("contact and retention helpers", () => {
  it("needs all seven contact fields", () => {
    assert.isTrue(contactIsComplete(contact()));
    assert.isFalse(contactIsComplete({ ...contact(), staffTerm: "" }));
    assert.isFalse(contactIsComplete(null));
  });

  it("counts retention in months", () => {
    assert.equal(retentionInMonths(2, "YEARS"), 24);
    assert.equal(retentionInMonths(18, "MONTHS"), 18);
    assert.isNull(retentionInMonths(2, "WEEKS"));
  });
});
