import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import { AdvancedSettingShow } from "./AdvancedSettingShow";

/**
 * avniproject/avni-webapp#1872 - a subject type's read-only page shows whether consent is on and which guardians may
 * consent, on Person and Individual subject types only.
 */

jest.mock("../../common/utils/httpClient", () => ({
  httpClient: { get: jest.fn(() => Promise.resolve({ data: {} })) },
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SWITCH = "Ask for consent before registration";
const MINOR = "Parent or lawful guardian of a minor (under 18)";
const DISABILITY = "Lawful guardian of a person with disability";

let container;
let root;

const render = async (type, settings) =>
  act(async () =>
    root.render(
      <AdvancedSettingShow
        locationTypes={[]}
        subjectType={{ uuid: "st-1", type, settings }}
      />,
    ),
  );

// The Yes or No under a label, as BooleanStatusInShow lays it out.
const valueOf = (label) => {
  const labelElement = [...container.querySelectorAll("label")].find(
    (element) => element.textContent === label,
  );
  return (
    labelElement && labelElement.parentElement.textContent.slice(label.length)
  );
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("AdvancedSettingShow consent", () => {
  it("shows whether consent is on and which guardian options are on", async () => {
    await render("Person", {
      consentRequired: true,
      minorGuardianAllowed: true,
      disabilityGuardianAllowed: false,
    });

    assert.equal(valueOf(SWITCH), "Yes");
    assert.equal(valueOf(MINOR), "Yes");
    assert.equal(valueOf(DISABILITY), "No");
  });

  it("shows No for all three when the settings do not mention them", async () => {
    await render("Individual", {});

    assert.equal(valueOf(SWITCH), "No");
    assert.equal(valueOf(MINOR), "No");
    assert.equal(valueOf(DISABILITY), "No");
  });

  ["Group", "Household", "User"].forEach((type) => {
    it(`does not show them on a ${type} subject type`, async () => {
      await render(type, { consentRequired: true });

      assert.notInclude(container.textContent, SWITCH);
    });
  });

  it("keeps the display rows hidden when the only settings are the consent ones", async () => {
    await render("Person", {
      consentRequired: true,
      consentSwitchedOnDateTime: "2026-12-22T08:30:00.000Z",
    });

    assert.notInclude(container.textContent, "Display Registration Details");
  });

  it("still shows the display rows when the subject type has them", async () => {
    await render("Person", {
      displayRegistrationDetails: true,
      consentRequired: true,
    });

    assert.equal(valueOf("Display Registration Details"), "Yes");
  });
});
