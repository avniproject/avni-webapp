import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import NoticeTab from "./NoticeTab";
import { linkOptions } from "./linkOptions";
import {
  PERSON,
  draft,
  operationalModules,
  options,
  purpose,
} from "./fixtures";
import {
  buttonNamed,
  choose,
  click,
  field,
  menuOptions,
  pick,
  typeInto,
} from "./pageTestKit";

const mockRenderCounts = {};
// Counts how often each text box (named by its aria-label) renders.
jest.mock("@mui/material", () => {
  const actual = jest.requireActual("@mui/material");
  const React = require("react");
  return {
    ...actual,
    TextField: React.forwardRef((props, ref) => {
      const name =
        props.slotProps &&
        props.slotProps.htmlInput &&
        props.slotProps.htmlInput["aria-label"];
      if (name) mockRenderCounts[name] = (mockRenderCounts[name] || 0) + 1;
      return React.createElement(actual.TextField, { ...props, ref });
    }),
  };
});
jest.mock("../../common/components/ToolTip", () => ({ ToolTip: () => null }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const offered = linkOptions(operationalModules(), PERSON);
const ownItems = [{ uuid: "di1", name: "Ration shop visits" }];
// One copy, as the page keeps one in state, so unchanged rows can skip re-rendering.
const theOptions = options();
let container;
let root;
let latest;

const Harness = ({ initial, readOnly = false, problems = [] }) => {
  const [notice, setNotice] = useState(initial);
  latest = notice;
  return (
    <NoticeTab
      notice={notice}
      options={theOptions}
      offered={offered}
      orgDataItems={ownItems}
      readOnly={readOnly}
      problems={problems}
      onChange={setNotice}
    />
  );
};

const open = async (initial = draft(), props = {}) =>
  act(async () =>
    root.render(
      <Harness key={JSON.stringify(initial)} initial={initial} {...props} />,
    ),
  );
const optionTexts = (select) =>
  [...select.querySelectorAll("option")].map((option) => option.textContent);
const checkbox = (label) =>
  container.querySelector(`input[type="checkbox"][aria-label="${label}"]`);
// Opening and closing a section or an item changes nothing, so those toggles are not counted.
const writeControls = () =>
  [...container.querySelectorAll("input, textarea, select, button")].filter(
    (input) =>
      input.type !== "hidden" &&
      input.getAttribute("aria-hidden") !== "true" &&
      !input.hasAttribute("aria-expanded") &&
      !["Expand all", "Collapse all"].includes(input.textContent.trim()),
  );

beforeEach(() => {
  Object.keys(mockRenderCounts).forEach((key) => delete mockRenderCounts[key]);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("NoticeTab", () => {
  it("offers a purpose only its subject type's forms", async () => {
    await open();
    const offeredNames = await menuOptions("Purpose 1 forms");
    assert.deepEqual(offeredNames, [
      "Programme: Pregnancy",
      "Encounter: Screening",
      "Encounter: ANC (Pregnancy)",
    ]);
    assert.notInclude(offeredNames.join(), "Survey");
    assert.notInclude(offeredNames.join(), "Visit");
  });

  it("links a purpose to a form with all three keys, two empty", async () => {
    await open();
    await pick("Purpose 1 forms", "Encounter: Screening");
    assert.deepEqual(latest.purposes[0].links, [
      { subjectTypeUuid: PERSON, programUuid: null, encounterTypeUuid: null },
      {
        subjectTypeUuid: null,
        programUuid: null,
        encounterTypeUuid: "et-screening",
      },
    ]);
  });

  it("names every option with Avni's English label", async () => {
    await open();
    assert.deepEqual(optionTexts(field("Purpose 1 category")), [
      "Choose a category",
      "Screening and early detection",
      "Referral and follow-up",
    ]);
    assert.deepEqual(optionTexts(field("Recipient 1 type")), [
      "Choose a type",
      "Health care providers",
      "Government departments",
    ]);
    assert.deepEqual(optionTexts(field("Unit")), [
      "Choose a unit",
      "months",
      "years",
    ]);
    assert.deepEqual(optionTexts(field("Counted from")), [
      "Choose when it starts",
      "the last visit",
      "registration",
    ]);
    assert.deepEqual(optionTexts(field("Withdrawal effect")), [
      "Choose what happens",
      "we stop collecting new information and stop services",
      "we stop collecting new information",
    ]);
    assert.isOk(checkbox("Tell the field worker"));
    assert.isOk(checkbox("Phone us"));
    assert.deepEqual(await menuOptions("Purpose 1 Avni data items"), [
      "Phone number",
    ]);
    assert.deepEqual(await menuOptions("Purpose 1 organisation data items"), [
      "Ration shop visits",
    ]);
  });

  it("hides a retired option from new picks, and marks it where already chosen", async () => {
    await open();
    assert.deepEqual(await menuOptions("Purpose 1 tags"), []);
    await open(draft({ purposes: [purpose({ tagCodes: ["OLD_TAG"] })] }));
    assert.include(
      container.textContent,
      "Old tag (retired; use Photos are taken)",
    );
  });

  it("keeps the always-on channel ticked", async () => {
    await open(draft({ withdrawalChannels: ["PHONE"] }));
    const fieldWorker = checkbox("Tell the field worker");
    assert.isTrue(fieldWorker.checked);
    assert.isTrue(fieldWorker.disabled);
    await click(fieldWorker);
    assert.isTrue(checkbox("Tell the field worker").checked);
    await click(checkbox("Phone us"));
    assert.deepEqual(latest.withdrawalChannels, ["FIELD_WORKER"]);
  });

  it("stops the detail at 160 characters, and counts them", async () => {
    await open();
    await typeInto(field("Purpose 1 detail"), "x".repeat(161));
    assert.equal(latest.purposes[0].detail.length, 160);
    assert.include(container.textContent, "160/160");
  });

  it("says reply days must be from 1 to 90", async () => {
    await open();
    await typeInto(field("Reply days"), "0");
    assert.include(container.textContent, "Reply days must be from 1 to 90");
    await typeInto(field("Reply days"), "91");
    assert.include(container.textContent, "Reply days must be from 1 to 90");
    await typeInto(field("Reply days"), "90");
    assert.notInclude(container.textContent, "Reply days must be from 1 to 90");
    assert.strictEqual(latest.replyDays, 90);
  });

  ["0", "-3", "1.5"].forEach((typed) =>
    it(`refuses ${typed} as a retention count, shows why by the field, and sends no such number`, async () => {
      await open();
      await typeInto(field("Keep for"), typed);
      assert.isNull(latest.retentionCount);
      assert.equal(field("Keep for").value, typed);
      assert.include(
        container.textContent,
        "Keep for must be a whole number of 1 or more",
      );
      await typeInto(field("Keep for"), "2");
      assert.strictEqual(latest.retentionCount, 2);
      assert.notInclude(container.textContent, "must be a whole number of 1");
    }),
  );

  it("keeps retention a whole number of the chosen unit", async () => {
    await open();
    await typeInto(field("Keep for"), "18");
    await choose(field("Unit"), "MONTHS");
    await choose(field("Counted from"), "REGISTRATION");
    assert.strictEqual(latest.retentionCount, 18);
    assert.equal(latest.retentionUnit, "MONTHS");
    assert.equal(latest.retentionTrigger, "REGISTRATION");
    await typeInto(field("Keep for"), "");
    assert.isNull(latest.retentionCount);
  });

  it("adds a purpose with its own id, and removes one from the recipients that served it", async () => {
    await open();
    await click(buttonNamed("Add purpose"));
    assert.equal(latest.purposes.length, 2);
    const added = latest.purposes[1];
    assert.match(added.uuid, /^[0-9a-f-]{36}$/);
    assert.deepEqual(
      { ...added, uuid: undefined },
      {
        uuid: undefined,
        name: "",
        categoryCode: null,
        detail: null,
        displayOrder: 1,
        dataItemCodes: [],
        orgDataItemUuids: [],
        tagCodes: [],
        links: [],
      },
    );
    await click(container.querySelector('[aria-label="Remove purpose 1"]'));
    assert.deepEqual(
      latest.purposes.map((p) => p.uuid),
      [added.uuid],
    );
    assert.deepEqual(latest.recipients[0].purposeUuids, []);
  });

  it("edits a recipient's type, names and purposes", async () => {
    await open();
    await choose(field("Recipient 1 type"), "GOVERNMENT");
    await typeInto(field("Recipient 1 names"), "District health office");
    assert.equal(latest.recipients[0].typeCode, "GOVERNMENT");
    assert.equal(latest.recipients[0].names, "District health office");
    await click(buttonNamed("Add recipient"));
    assert.equal(latest.recipients.length, 2);
    assert.deepEqual(await menuOptions("Recipient 2 purposes"), [
      "Screening and early detection",
    ]);
  });

  it("re-renders only the purpose being typed in", async () => {
    await open(
      draft({
        purposes: [purpose(), purpose({ uuid: "p2", name: "Referral" })],
      }),
    );
    const before = mockRenderCounts["Purpose 2 name"];
    await typeInto(field("Purpose 1 name"), "Screening");
    assert.equal(latest.purposes[0].name, "Screening");
    assert.equal(mockRenderCounts["Purpose 2 name"], before);
  });

  it("does not re-render the recipients when typing in a purpose's detail", async () => {
    await open();
    const before = mockRenderCounts["Recipient 1 names"];
    await typeInto(field("Purpose 1 detail"), "More about screening");
    assert.equal(latest.purposes[0].detail, "More about screening");
    assert.equal(mockRenderCounts["Recipient 1 names"], before);
    await typeInto(field("Purpose 1 name"), "Screening");
    assert.isAbove(mockRenderCounts["Recipient 1 names"], before);
  });

  it("lets nothing change when read-only", async () => {
    await open(draft(), { readOnly: true });
    assert.isAbove(writeControls().length, 10);
    writeControls().forEach((control) =>
      assert.isTrue(
        control.disabled,
        control.getAttribute("aria-label") || control.textContent,
      ),
    );
  });
});

describe("NoticeTab: sections and items that open and close", () => {
  const purposeBox = (uuid) =>
    container.querySelector(`[data-purpose="${uuid}"]`);
  const isOpen = (element) =>
    element.querySelector("[aria-expanded]").getAttribute("aria-expanded") ===
    "true";

  it("sums up each purpose on its closed header: name, category and counts", async () => {
    await open(
      draft({
        purposes: [purpose(), purpose({ uuid: "p2", name: "Referral" })],
      }),
    );
    const header = purposeBox("p2").querySelector("[aria-expanded]");
    assert.include(header.textContent, "Purpose 2: Referral");
    assert.include(
      header.textContent,
      "Screening and early detection · 1 form · 1 data item · 1 tag",
    );
  });

  it("starts every purpose closed, and opens them all with Expand all", async () => {
    await open(
      draft({
        purposes: [purpose(), purpose({ uuid: "p2", name: "Referral" })],
      }),
    );
    assert.isFalse(isOpen(purposeBox("p1")));
    assert.isFalse(isOpen(purposeBox("p2")));
    await click(buttonNamed("Expand all"));
    assert.isTrue(isOpen(purposeBox("p1")));
    assert.isTrue(isOpen(purposeBox("p2")));
    container
      .querySelectorAll("[data-section]")
      .forEach((section) => assert.isTrue(isOpen(section)));
    await click(buttonNamed("Collapse all"));
    assert.isFalse(isOpen(purposeBox("p1")));
    container
      .querySelectorAll("[data-section]")
      .forEach((section) => assert.isFalse(isOpen(section)));
  });

  it("opens the section and the purpose a save names a problem in", async () => {
    await open(draft(), {
      problems: [
        { elementUuid: "p1", field: "name", message: "Name is taken" },
      ],
    });
    assert.isTrue(isOpen(container.querySelector('[data-section="purposes"]')));
    assert.isTrue(isOpen(purposeBox("p1")));
    assert.isFalse(
      isOpen(container.querySelector('[data-section="recipients"]')),
    );
  });

  it("shows where to add the organisation's own data items when it has none", async () => {
    await act(async () =>
      root.render(
        <NoticeTab
          notice={draft()}
          options={theOptions}
          offered={offered}
          orgDataItems={[]}
          readOnly={false}
          problems={[]}
          onChange={() => {}}
        />,
      ),
    );
    const hint = [...container.querySelectorAll("a")].find(
      (a) => a.textContent === "Personal Data Items",
    );
    assert.equal(hint.getAttribute("href"), "#/appdesigner/personalDataItem");
    assert.include(
      purposeBox("p1").textContent,
      "No data items of this organisation yet. Add them in Personal Data Items.",
    );
  });

  it("shows no hint when the organisation has data items of its own", async () => {
    await open();
    assert.notInclude(
      container.textContent,
      "No data items of this organisation yet",
    );
  });

  it("opens a closed purpose when a save names a problem in it", async () => {
    await open(
      draft({
        purposes: [purpose(), purpose({ uuid: "p2", name: "Referral" })],
      }),
      {
        problems: [
          { elementUuid: "p2", field: "name", message: "Name is taken" },
        ],
      },
    );
    assert.isTrue(isOpen(purposeBox("p2")));
    assert.include(purposeBox("p2").textContent, "Name is taken");
  });

  it("opens a newly added purpose", async () => {
    await open();
    await click(buttonNamed("Add purpose"));
    const added = latest.purposes[1];
    assert.isTrue(isOpen(purposeBox(added.uuid)));
    assert.include(purposeBox(added.uuid).textContent, "No name yet");
  });

  it("puts the notice in sections that start closed, each with a short summary", async () => {
    await open();
    const sections = [...container.querySelectorAll("[data-section]")];
    assert.deepEqual(
      sections.map((section) => section.getAttribute("data-section")),
      ["purposes", "recipients", "retention", "withdrawal"],
    );
    sections.forEach((section) => assert.isFalse(isOpen(section)));
    assert.deepEqual(
      sections.map(
        (section) =>
          section.querySelector(
            "[aria-expanded] h6, [aria-expanded] .MuiTypography-h6",
          ).textContent,
      ),
      ["Purposes", "Recipients", "Retention", "Withdrawal"],
    );
    assert.include(sections[0].textContent, "1 purpose");
    assert.include(sections[1].textContent, "1 recipient");
  });

  it("keeps every drop-down label above its box", async () => {
    await open(draft({ retentionUnit: null }));
    const label = [...container.querySelectorAll("label")].find(
      (l) => l.textContent.trim() === "Unit",
    );
    assert.equal(label.getAttribute("data-shrink"), "true");
  });
});
