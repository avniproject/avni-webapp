import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import { AdvancedSettings } from "./AdvancedSettings";

/**
 * avniproject/avni-webapp#1872 - where the consent controls appear under Advanced settings.
 *
 * Only on an existing Person or Individual subject type, judged by the type as saved (the type field on the page can
 * be changed before Save). Not when creating one: a new subject type has no published notice, so consent cannot be
 * on yet.
 */

jest.mock("../../common/utils/httpClient", () => ({
  httpClient: { get: jest.fn(() => Promise.resolve({ data: [] })) },
}));
jest.mock("../../common/components/ToolTip", () => ({ ToolTip: () => null }));
jest.mock("./ConsentSwitchApi", () => ({
  ...jest.requireActual("./ConsentSwitchApi"),
  saveConsentSwitch: jest.fn(),
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SWITCH = "Ask for consent before registration";

let container;
let root;

const render = async ({ type = "Person", settings = {}, ...props } = {}) =>
  act(async () =>
    root.render(
      <AdvancedSettings
        subjectType={{
          uuid: "st-1",
          name: "Person",
          type,
          settings,
          locationTypeUUIDs: [],
        }}
        dispatch={jest.fn()}
        locationTypes={[]}
        formMappings={[]}
        {...props}
      />,
    ),
  );

const has = (label) => container.textContent.includes(label);

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("AdvancedSettings consent controls", () => {
  it("shows the consent controls on a saved Person subject type", async () => {
    await render({ savedSubjectTypeType: "Person" });

    assert.isTrue(has(SWITCH));
    assert.isTrue(has("Parent or lawful guardian of a minor (under 18)"));
    assert.isTrue(has("Lawful guardian of a person with disability"));
  });

  it("shows them on a saved Individual subject type", async () => {
    await render({ type: "Individual", savedSubjectTypeType: "Individual" });

    assert.isTrue(has(SWITCH));
  });

  it("does not show them when creating a subject type", async () => {
    await render();

    assert.isFalse(has(SWITCH));
  });

  ["Group", "Household", "User"].forEach((type) => {
    it(`does not show them on a ${type} subject type`, async () => {
      await render({ type, savedSubjectTypeType: type });

      assert.isFalse(has(SWITCH));
    });
  });

  it("goes by the type as saved, not the type field changed on the page", async () => {
    await render({ type: "Group", savedSubjectTypeType: "Person" });
    assert.isTrue(has(SWITCH));

    await render({ type: "Person", savedSubjectTypeType: "Group" });
    assert.isFalse(has(SWITCH));
  });

  it("shows them even when the subject type has no other settings", async () => {
    await render({ settings: {}, savedSubjectTypeType: "Person" });

    assert.isTrue(has(SWITCH));
  });

  // Before #1872, these two switches showed only when settings had anything in them. The first consent change on a
  // subject type with empty settings must not make them appear, reading as off when nothing has changed.
  it("keeps the display switches hidden when the only settings are the consent ones", async () => {
    await render({
      settings: {
        consentRequired: true,
        consentSwitchedOnDateTime: "2026-12-22T08:30:00.000Z",
        minorGuardianAllowed: false,
        disabilityGuardianAllowed: false,
      },
      savedSubjectTypeType: "Person",
    });

    assert.isFalse(has("Display Registration Details"));
    assert.isFalse(has("Display Planned Encounters"));
  });

  it("still shows the display switches when the subject type has them", async () => {
    await render({
      settings: { displayRegistrationDetails: true, consentRequired: true },
      savedSubjectTypeType: "Person",
    });

    assert.isTrue(has("Display Registration Details"));
    assert.isTrue(has("Display Planned Encounters"));
  });
});
