import { act, useReducer } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import { HttpError } from "react-admin";
import { ConsentSettings } from "./ConsentSettings";
import { saveConsentSwitch } from "./ConsentSwitchApi";
import { subjectTypeReducer } from "../Reducers";
import { subjectTypeInitialState } from "../Constant";
import Types from "./Types";

/**
 * avniproject/avni-webapp#1872 - the consent switch and the two guardian options on a subject type's edit page.
 *
 * Each change is saved at once through its own call (avniproject/avni-server#1145), never through the page's Save.
 * A refusal leaves the control where it was and shows the server's sentence. A reply that arrives after the page
 * has gone, or after it moved to another subject type, is ignored.
 */

jest.mock("./ConsentSwitchApi", () => ({
  ...jest.requireActual("./ConsentSwitchApi"),
  saveConsentSwitch: jest.fn(),
}));
jest.mock("../../common/components/ToolTip", () => ({ ToolTip: () => null }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SWITCH = "Ask for consent before registration";
const MINOR = "Parent or lawful guardian of a minor (under 18)";
const DISABILITY = "Lawful guardian of a person with disability";

let container;
let root;
let probe;

// Holds the subject type in the page's own reducer, so what ConsentSettings dispatches shows on screen.
const Harness = ({ initial }) => {
  const [subjectType, dispatch] = useReducer(subjectTypeReducer, initial);
  probe.state = subjectType;
  probe.dispatch = dispatch;
  const recordingDispatch = (action) => {
    probe.dispatched.push(action);
    dispatch(action);
  };
  return (
    <ConsentSettings subjectType={subjectType} dispatch={recordingDispatch} />
  );
};

const render = async (settings = {}) =>
  act(async () =>
    root.render(
      <Harness
        initial={{
          ...subjectTypeInitialState,
          uuid: "st-person",
          type: "Person",
          settings,
        }}
      />,
    ),
  );

const control = (label) => container.querySelector(`input[name="${label}"]`);
const toggle = async (label) => act(async () => control(label).click());
const alertText = () => container.querySelector('[role="alert"]')?.textContent;

const pending = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const reply = (overrides) => ({
  consentRequired: false,
  consentSwitchedOnDateTime: null,
  minorGuardianAllowed: false,
  disabilityGuardianAllowed: false,
  ...overrides,
});

beforeEach(() => {
  saveConsentSwitch.mockReset();
  probe = { dispatched: [] };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("ConsentSettings", () => {
  it("shows the switch and both guardian options with the agreed labels", async () => {
    await render();

    [SWITCH, MINOR, DISABILITY].forEach((label) => {
      assert.include(container.textContent, label);
      assert.isNotNull(control(label), label);
      assert.isFalse(control(label).checked, label);
    });
  });

  it("shows the values the subject type already has", async () => {
    await render({
      consentRequired: true,
      minorGuardianAllowed: false,
      disabilityGuardianAllowed: true,
    });

    assert.isTrue(control(SWITCH).checked);
    assert.isFalse(control(MINOR).checked);
    assert.isTrue(control(DISABILITY).checked);
  });

  it("saves the switch at once through its own call, before any page save", async () => {
    saveConsentSwitch.mockResolvedValue(
      reply({
        consentRequired: true,
        consentSwitchedOnDateTime: "2026-12-22T08:30:00.000Z",
      }),
    );
    await render();

    await toggle(SWITCH);

    assert.deepEqual(saveConsentSwitch.mock.calls, [
      [
        "st-person",
        {
          consentRequired: true,
          minorGuardianAllowed: false,
          disabilityGuardianAllowed: false,
        },
      ],
    ]);
    assert.isTrue(control(SWITCH).checked);
    assert.isUndefined(alertText());
  });

  it("takes all four values from the server's reply, including the first switch-on date", async () => {
    saveConsentSwitch.mockResolvedValue(
      reply({
        consentRequired: true,
        consentSwitchedOnDateTime: "2026-12-22T08:30:00.000Z",
        disabilityGuardianAllowed: true,
      }),
    );
    await render({ displayRegistrationDetails: true });

    await toggle(SWITCH);

    assert.deepEqual(probe.state.settings, {
      displayRegistrationDetails: true,
      consentRequired: true,
      consentSwitchedOnDateTime: "2026-12-22T08:30:00.000Z",
      minorGuardianAllowed: false,
      disabilityGuardianAllowed: true,
    });
    assert.isTrue(
      control(DISABILITY).checked,
      "the server's stored value wins over what the screen had",
    );
  });

  [
    "Consent can't be switched on for Person yet. It needs a published notice.",
    "Consent can't be switched on for Person yet. It needs a Consent form.",
    "Consent can't be switched on for Person yet. It needs a published notice and a Consent form.",
  ].forEach((sentence) => {
    it(`keeps the switch off and shows the server's reason: ${sentence}`, async () => {
      saveConsentSwitch.mockRejectedValue(
        new HttpError(sentence, 400, { message: sentence }),
      );
      await render();

      await toggle(SWITCH);

      assert.isFalse(control(SWITCH).checked);
      assert.equal(alertText(), sentence);
      assert.deepEqual(probe.dispatched, []);
    });
  });

  [
    [
      403,
      "You need the Edit subject type permission to change consent settings.",
    ],
    [404, "Subject type not found."],
    [
      400,
      "Consent can only be set up for Person and Individual subject types.",
    ],
  ].forEach(([status, sentence]) => {
    it(`leaves a guardian option as it was and shows the server's reason for a ${status}`, async () => {
      saveConsentSwitch.mockRejectedValue(
        new HttpError(sentence, status, { message: sentence }),
      );
      await render({ minorGuardianAllowed: true });

      await toggle(MINOR);

      assert.isTrue(control(MINOR).checked);
      assert.equal(alertText(), sentence);
      assert.deepEqual(probe.dispatched, []);
    });
  });

  it("shows a useful sentence when the refusal carries no reason", async () => {
    saveConsentSwitch.mockRejectedValue(new HttpError("Bad Request", 400));
    await render();

    await toggle(SWITCH);

    assert.equal(
      alertText(),
      "The server refused this without a reason. Check the subject type's notice and Consent form, then try again.",
    );
  });

  [
    ["a string", "ok"],
    ["null", null],
    ["an array", []],
  ].forEach(([name, body]) => {
    it(`falls back to the values sent when the reply body is ${name}`, async () => {
      saveConsentSwitch.mockResolvedValue(body);
      await render();

      await toggle(SWITCH);

      assert.equal(alertText(), undefined);
      assert.isTrue(probe.state.settings.consentRequired);
    });
  });

  it("clears the last refusal when the next change is saved", async () => {
    saveConsentSwitch.mockRejectedValueOnce(
      new HttpError("Subject type not found.", 404),
    );
    saveConsentSwitch.mockResolvedValueOnce(
      reply({ minorGuardianAllowed: true }),
    );
    await render();

    await toggle(SWITCH);
    assert.equal(alertText(), "Subject type not found.");
    await toggle(MINOR);

    assert.isUndefined(alertText());
    assert.isTrue(control(MINOR).checked);
  });

  it("saves each guardian option at once in the same way", async () => {
    saveConsentSwitch.mockResolvedValueOnce(
      reply({ consentRequired: true, minorGuardianAllowed: true }),
    );
    saveConsentSwitch.mockResolvedValueOnce(
      reply({
        consentRequired: true,
        minorGuardianAllowed: true,
        disabilityGuardianAllowed: true,
      }),
    );
    await render({ consentRequired: true });

    await toggle(MINOR);
    await toggle(DISABILITY);

    assert.deepEqual(saveConsentSwitch.mock.calls, [
      [
        "st-person",
        {
          consentRequired: true,
          minorGuardianAllowed: true,
          disabilityGuardianAllowed: false,
        },
      ],
      [
        "st-person",
        {
          consentRequired: true,
          minorGuardianAllowed: true,
          disabilityGuardianAllowed: true,
        },
      ],
    ]);
    assert.isTrue(control(MINOR).checked);
    assert.isTrue(control(DISABILITY).checked);
  });

  // Conductor decision: the guardian options stay usable while consent is off.
  it("lets the guardian options be set while consent is off", async () => {
    await render();

    assert.isFalse(control(MINOR).disabled);
    assert.isFalse(control(DISABILITY).disabled);
  });

  it("disables all three while a save is in flight, so a second change cannot race the first", async () => {
    const call = pending();
    saveConsentSwitch.mockReturnValue(call.promise);
    await render();

    await toggle(SWITCH);
    [SWITCH, MINOR, DISABILITY].forEach((label) =>
      assert.isTrue(control(label).disabled, label),
    );

    await act(async () => call.resolve(reply({ consentRequired: true })));
    [SWITCH, MINOR, DISABILITY].forEach((label) =>
      assert.isFalse(control(label).disabled, label),
    );
  });

  it("ignores a reply that arrives after the page has gone", async () => {
    const call = pending();
    saveConsentSwitch.mockReturnValue(call.promise);
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    await render();
    await toggle(SWITCH);

    await act(async () => root.unmount());
    await act(async () => call.resolve(reply({ consentRequired: true })));

    assert.deepEqual(probe.dispatched, []);
    assert.equal(consoleError.mock.calls.length, 0);
    consoleError.mockRestore();
    root = createRoot(container);
  });

  it("ignores a refusal that arrives after the page has gone", async () => {
    const call = pending();
    saveConsentSwitch.mockReturnValue(call.promise);
    await render();
    await toggle(SWITCH);

    await act(async () => root.unmount());
    await act(async () =>
      call.reject(new HttpError("Subject type not found.", 404)),
    );

    assert.deepEqual(probe.dispatched, []);
    root = createRoot(container);
  });

  it("ignores a reply for a subject type no longer shown", async () => {
    const call = pending();
    saveConsentSwitch.mockReturnValue(call.promise);
    await render();
    await toggle(SWITCH);

    await act(async () =>
      probe.dispatch({
        type: "setData",
        payload: { uuid: "st-other", type: "Person", settings: {} },
      }),
    );
    await act(async () => call.resolve(reply({ consentRequired: true })));

    assert.isFalse(control(SWITCH).checked);
    assert.notProperty(probe.state.settings, "consentRequired");
    [SWITCH, MINOR, DISABILITY].forEach((label) =>
      assert.isFalse(control(label).disabled, label),
    );
  });

  it("ignores a refusal for a subject type no longer shown", async () => {
    const call = pending();
    saveConsentSwitch.mockReturnValue(call.promise);
    await render();
    await toggle(SWITCH);

    await act(async () =>
      probe.dispatch({
        type: "setData",
        payload: { uuid: "st-other", type: "Person", settings: {} },
      }),
    );
    await act(async () =>
      call.reject(new HttpError("Subject type not found.", 404)),
    );

    assert.isUndefined(alertText());
  });
});

describe("Types.offersConsent", () => {
  it("offers consent only on Person and Individual subject types", () => {
    assert.isTrue(Types.offersConsent("Person"));
    assert.isTrue(Types.offersConsent("Individual"));
    assert.isFalse(Types.offersConsent("Group"));
    assert.isFalse(Types.offersConsent("Household"));
    assert.isFalse(Types.offersConsent("User"));
    assert.isFalse(Types.offersConsent(undefined));
  });
});
