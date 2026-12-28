import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import PublishDialog from "./PublishDialog";
import { buttonNamed, click, field, typeInto } from "./pageTestKit";

// pageTestKit reads httpClient; this dialog never calls it.
jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn() },
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;
let onConfirm;
let onCancel;

const wordingOnly = () => ({
  liveVersionUuid: "v1",
  liveVersionLabel: "2026.1.0",
  changes: [
    {
      kind: "translationChanged",
      elementUuid: "p1",
      needsFreshConsent: false,
      text: 'A translation of "Care" changed',
    },
  ],
  suggestedLabel: "2026.1.1",
  suggestedReconsent: false,
});
const withFreshConsent = () => ({
  liveVersionUuid: "v1",
  liveVersionLabel: "2026.1.0",
  changes: [
    {
      kind: "purposeRenamed",
      elementUuid: "p1",
      needsFreshConsent: false,
      text: 'Purpose "Care" is now called "Health care"',
    },
    {
      kind: "dataItemAdded",
      elementUuid: "p1",
      needsFreshConsent: true,
      text: '"Health care" now also collects: Photo of your face',
    },
  ],
  suggestedLabel: "2026.2.0",
  suggestedReconsent: true,
});

const render = async (props) =>
  act(async () =>
    root.render(
      <PublishDialog
        open
        onConfirm={onConfirm}
        onCancel={onCancel}
        busy={false}
        warnings={[]}
        {...props}
      />,
    ),
  );
const body = () => document.body.textContent;
const radio = (label) =>
  document.body.querySelector(`input[type="radio"][aria-label="${label}"]`);
const changeItem = (text) =>
  [...document.body.querySelectorAll("[data-change]")].find((item) =>
    item.textContent.includes(text),
  );

beforeEach(() => {
  onConfirm = jest.fn();
  onCancel = jest.fn();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("PublishDialog", () => {
  it("publishes only on Confirm, with the label and the consent-again choice", async () => {
    await render({ changes: wordingOnly() });
    assert.include(body(), "Publish this notice?");
    assert.equal(onConfirm.mock.calls.length, 0);
    await click(buttonNamed("Cancel"));
    assert.equal(onCancel.mock.calls.length, 1);
    assert.equal(onConfirm.mock.calls.length, 0);
    await click(buttonNamed("Confirm"));
    assert.deepEqual(onConfirm.mock.calls, [
      [{ versionLabel: "2026.1.1", reconsentRequired: false }],
    ]);
  });

  it("lets the suggested label be changed, and needs one", async () => {
    await render({ changes: wordingOnly() });
    assert.equal(field("Version label").value, "2026.1.1");
    await typeInto(field("Version label"), " 2026.3.0 ");
    await click(buttonNamed("Confirm"));
    assert.deepEqual(onConfirm.mock.calls, [
      [{ versionLabel: "2026.3.0", reconsentRequired: false }],
    ]);
    await typeInto(field("Version label"), "  ");
    assert.isTrue(buttonNamed("Confirm").disabled);
  });

  it("lists changed conditions, methods and internal tags, and marks those that ask people again", async () => {
    const change = (kind, needsFreshConsent, text) => ({
      kind,
      elementUuid: "p1",
      needsFreshConsent,
      text,
    });
    await render({
      changes: {
        ...withFreshConsent(),
        changes: [
          change("conditionAdded", true, '"Care" now also covers: Diabetes'),
          change("collectionMethodAdded", true, '"Care" now also uses: SMS'),
          change("collectionMethodRemoved", false, "no longer uses: Photos"),
          change("conditionAdded", false, "which the notice doesn't show: TB"),
          change("internalTagAdded", false, "has a new internal tag"),
        ],
      },
    });
    const fresh = (text) => changeItem(text).getAttribute("data-fresh");
    assert.equal(fresh("now also covers: Diabetes"), "true");
    assert.include(changeItem("Diabetes").textContent, "Asks people again");
    assert.equal(fresh("now also uses: SMS"), "true");
    assert.equal(fresh("no longer uses: Photos"), "false");
    assert.equal(fresh("doesn't show: TB"), "false");
    assert.equal(fresh("has a new internal tag"), "false");
    assert.notInclude(
      changeItem("has a new internal tag").textContent,
      "Asks people again",
    );
  });

  it("asks people again when a change needs fresh consent, and marks that change", async () => {
    await render({ changes: withFreshConsent() });
    assert.include(body(), "Changes since version 2026.1.0");
    assert.isTrue(radio("Ask people to consent again").checked);
    assert.isFalse(radio("No new consent needed").checked);
    assert.equal(
      changeItem("now also collects").getAttribute("data-fresh"),
      "true",
    );
    assert.include(
      changeItem("now also collects").textContent,
      "Asks people again",
    );
    assert.equal(
      changeItem("is now called").getAttribute("data-fresh"),
      "false",
    );
    assert.notInclude(
      changeItem("is now called").textContent,
      "Asks people again",
    );
  });

  it("needs no new consent for a translation fix, and the choice can be changed", async () => {
    await render({ changes: wordingOnly() });
    assert.isTrue(radio("No new consent needed").checked);
    await click(radio("Ask people to consent again"));
    await click(buttonNamed("Confirm"));
    assert.deepEqual(onConfirm.mock.calls, [
      [{ versionLabel: "2026.1.1", reconsentRequired: true }],
    ]);
  });

  it("on the first publish, suggests the year's first label and asks people to consent", async () => {
    await render({
      changes: {
        liveVersionUuid: null,
        liveVersionLabel: null,
        changes: [],
        suggestedLabel: "2026.1.0",
        suggestedReconsent: true,
      },
    });
    assert.include(body(), "This is the first version of this notice.");
    assert.equal(field("Version label").value, "2026.1.0");
    assert.isTrue(radio("Ask people to consent again").checked);
  });

  it("shows why the changes could not be read, and still lets the label and choice be made", async () => {
    await render({ changesError: "Only a draft has changes to check" });
    assert.include(
      body(),
      "Could not read what changed since the live version: Only a draft has changes to check",
    );
    assert.equal(field("Version label").value, "");
    assert.isTrue(buttonNamed("Confirm").disabled);
    assert.isTrue(radio("Ask people to consent again").checked);
  });

  it("shows the forms no purpose covers, without stopping the publish", async () => {
    await render({
      changes: wordingOnly(),
      warnings: [{ message: 'No purpose covers the form "Screening form"' }],
    });
    assert.include(body(), 'No purpose covers the form "Screening form"');
    assert.isFalse(buttonNamed("Confirm").disabled);
  });

  it("shows the server's refusal, and disables Confirm while publishing", async () => {
    await render({
      changes: wordingOnly(),
      error:
        "Version 2026.1.1 is already used for Person. Choose another label",
    });
    assert.include(
      body(),
      "Version 2026.1.1 is already used for Person. Choose another label",
    );
    await render({ changes: wordingOnly(), busy: true });
    assert.isTrue(buttonNamed("Confirm").disabled);
  });

  it("cannot be cancelled or closed while the publish request is in flight", async () => {
    await render({ changes: wordingOnly(), busy: true });
    assert.isTrue(buttonNamed("Cancel").disabled);
    await act(async () =>
      document.body
        .querySelector('[role="dialog"]')
        .dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        ),
    );
    assert.equal(onCancel.mock.calls.length, 0);
    await render({ changes: wordingOnly(), busy: false });
    assert.isFalse(buttonNamed("Cancel").disabled);
  });
});
