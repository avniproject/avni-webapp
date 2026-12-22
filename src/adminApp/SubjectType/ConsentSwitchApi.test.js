import { assert } from "chai";
import { HttpError } from "react-admin";
import { httpClient } from "common/utils/httpClient";
import { CONSENT_SETTING_KEYS, consentSwitchRefusalMessage, saveConsentSwitch } from "./ConsentSwitchApi";

/**
 * avniproject/avni-webapp#1872 - the consent switch and the two guardian options are saved through their own call,
 * PUT /web/subjectType/{subjectTypeUuid}/consent (avniproject/avni-server#1145), never through the subject type's
 * page save. The server sets the date consent was first switched on; the screen never sends it.
 */

jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn() },
}));

const REPLY = {
  consentRequired: true,
  consentSwitchedOnDateTime: "2026-12-22T08:30:00.000Z",
  minorGuardianAllowed: false,
  disabilityGuardianAllowed: true,
};

beforeEach(() => {
  httpClient.fetchJson.mockReset();
  httpClient.fetchJson.mockResolvedValue({ status: 200, json: REPLY });
});

describe("saveConsentSwitch", () => {
  it("puts all three values to the subject type's consent route", async () => {
    await saveConsentSwitch("st-uuid", { consentRequired: true, minorGuardianAllowed: false, disabilityGuardianAllowed: true });

    assert.deepEqual(httpClient.fetchJson.mock.calls, [
      [
        "/web/subjectType/st-uuid/consent",
        {
          method: "PUT",
          body: JSON.stringify({ consentRequired: true, minorGuardianAllowed: false, disabilityGuardianAllowed: true }),
        },
      ],
    ]);
  });

  it("sends false for a value it was not given, so every call carries all three", async () => {
    await saveConsentSwitch("st-uuid", { minorGuardianAllowed: true });

    assert.deepEqual(JSON.parse(httpClient.fetchJson.mock.calls[0][1].body), {
      consentRequired: false,
      minorGuardianAllowed: true,
      disabilityGuardianAllowed: false,
    });
  });

  it("never sends the date consent was first switched on", async () => {
    await saveConsentSwitch("st-uuid", { ...REPLY, consentSwitchedOnDateTime: "2020-01-01T00:00:00.000Z" });

    assert.notProperty(JSON.parse(httpClient.fetchJson.mock.calls[0][1].body), "consentSwitchedOnDateTime");
  });

  it("returns the server's reply, or an empty object when there is none", async () => {
    assert.deepEqual(await saveConsentSwitch("st-uuid", REPLY), REPLY);

    httpClient.fetchJson.mockResolvedValueOnce({ status: 200, json: undefined });
    assert.deepEqual(await saveConsentSwitch("st-uuid", REPLY), {});
  });

  it("encodes the subject type uuid", async () => {
    await saveConsentSwitch("st 1/2", REPLY);

    assert.equal(httpClient.fetchJson.mock.calls[0][0], "/web/subjectType/st%201%2F2/consent");
  });

  it("names the four keys as the server stores them in the subject type's settings", () => {
    assert.deepEqual(CONSENT_SETTING_KEYS, {
      consentRequired: "consentRequired",
      consentSwitchedOnDateTime: "consentSwitchedOnDateTime",
      minorGuardianAllowed: "minorGuardianAllowed",
      disabilityGuardianAllowed: "disabilityGuardianAllowed",
    });
  });
});

describe("consentSwitchRefusalMessage", () => {
  // The refusals avniproject/avni-server#1145 answers, each as {message}; fetchJson puts the message on the error.
  [
    [403, "You need the Edit subject type permission to change consent settings."],
    [404, "Subject type not found."],
    [400, "Consent can only be set up for Person and Individual subject types."],
    [400, "Consent can't be switched on for Person yet. It needs a published notice."],
    [400, "Consent can't be switched on for Person yet. It needs a Consent form."],
    [400, "Consent can't be switched on for Person yet. It needs a published notice and a Consent form."],
  ].forEach(([status, sentence]) => {
    it(`shows the server's reason for a ${status}: ${sentence}`, () => {
      assert.equal(consentSwitchRefusalMessage(new HttpError(sentence, status, { message: sentence })), sentence);
    });
  });

  it("says something useful when the refusal carries no reason", () => {
    const noReason = "The server refused this without a reason. Check the subject type's notice and Consent form, then try again.";
    assert.equal(consentSwitchRefusalMessage(new HttpError("Bad Request", 400)), noReason);
    assert.equal(consentSwitchRefusalMessage(new HttpError("", 400)), noReason);
    assert.equal(consentSwitchRefusalMessage(undefined), noReason);
  });

  it("says the server does not support consent yet for a 404 with no reason", () => {
    const sentence = "This server does not support consent yet. Ask your Avni support team to update it.";
    assert.equal(consentSwitchRefusalMessage(new HttpError("Not Found", 404)), sentence);
    assert.equal(consentSwitchRefusalMessage(new HttpError("", 404)), sentence);
  });

  it("keeps the server's own reason for a 404 when there is one", () => {
    assert.equal(
      consentSwitchRefusalMessage(new HttpError("Subject type not found.", 404, { message: "Subject type not found." })),
      "Subject type not found.",
    );
  });

  it("gives a plain sentence when the server could not be reached", () => {
    const sentence = "Could not reach the server. Check the connection and try again.";
    assert.equal(consentSwitchRefusalMessage(new TypeError("Failed to fetch")), sentence);
    assert.equal(consentSwitchRefusalMessage(new Error("Network Error")), sentence);
  });
});
