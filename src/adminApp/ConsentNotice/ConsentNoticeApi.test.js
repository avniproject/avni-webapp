import { assert } from "chai";
import { HttpError } from "react-admin";
import { httpClient } from "common/utils/httpClient";
import {
  cloneVersion,
  createDraft,
  getChanges,
  getContact,
  getOptions,
  getVersion,
  isStaleCopyRefusal,
  listOrgDataItems,
  listVersions,
  problemsOf,
  publishVersion,
  refusalMessage,
  saveVersion,
} from "./ConsentNoticeApi";

jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn() },
}));

const lastCall = () => httpClient.fetchJson.mock.calls.at(-1);

beforeEach(() => {
  httpClient.fetchJson.mockReset();
  httpClient.fetchJson.mockResolvedValue({ json: { answered: true } });
});

describe("ConsentNoticeApi", () => {
  it("reads Avni's lists in English from the latest released set when none is named", async () => {
    await getOptions(undefined);
    assert.deepEqual(lastCall(), ["/web/consentTemplateSet/latest/options?locale=en"]);
    await getOptions("ts1");
    assert.deepEqual(lastCall(), ["/web/consentTemplateSet/ts1/options?locale=en"]);
  });

  it("reads the data protection contact, or null when there is none", async () => {
    httpClient.fetchJson.mockResolvedValueOnce({
      json: { organisationConfig: { dataProtectionContact: { name: "Asha" } } },
    });
    assert.deepEqual(await getContact(), { name: "Asha" });
    assert.deepEqual(lastCall(), ["/web/organisationConfig"]);
    httpClient.fetchJson.mockResolvedValueOnce({ json: { organisationConfig: {} } });
    assert.isNull(await getContact());
    httpClient.fetchJson.mockResolvedValueOnce({ json: {} });
    assert.isNull(await getContact());
  });

  it("lists a subject type's versions", async () => {
    assert.deepEqual(await listVersions("st 1"), { answered: true });
    assert.deepEqual(lastCall(), ["/web/consentNoticeVersion?subjectTypeUuid=st%201"]);
  });

  it("starts a draft from a domain sample, answered with the whole draft", async () => {
    assert.deepEqual(await createDraft("st1", "HEALTH"), { answered: true });
    assert.deepEqual(lastCall(), ["/web/consentNoticeVersion?subjectTypeUuid=st1&domain=HEALTH", { method: "POST" }]);
  });

  it("reads and saves a whole version", async () => {
    await getVersion("v1");
    assert.deepEqual(lastCall(), ["/web/consentNoticeVersion/v1"]);
    const notice = { uuid: "v1", version: 3, purposes: [] };
    await saveVersion("v1", notice);
    assert.deepEqual(lastCall(), ["/web/consentNoticeVersion/v1", { method: "PUT", body: JSON.stringify(notice) }]);
  });

  it("clones a version", async () => {
    await cloneVersion("v1");
    assert.deepEqual(lastCall(), ["/web/consentNoticeVersion/v1/clone", { method: "POST" }]);
  });

  it("publishes with the label, the consent-again choice and the version it was read at", async () => {
    await publishVersion("v1", { versionLabel: "2026.1.0", reconsentRequired: true, version: 4 });
    assert.deepEqual(lastCall(), [
      "/web/consentNoticeVersion/v1/publish",
      {
        method: "POST",
        body: JSON.stringify({ versionLabel: "2026.1.0", reconsentRequired: true, version: 4 }),
      },
    ]);
  });

  it("reads the changes since the live version", async () => {
    await getChanges("v1");
    assert.deepEqual(lastCall(), ["/web/consentNoticeVersion/v1/changes"]);
  });

  it("reads the organisation's own data items through the Personal Data Items calls", async () => {
    httpClient.fetchJson.mockResolvedValueOnce({ json: [{ uuid: "di1" }] });
    assert.deepEqual(await listOrgDataItems(), [{ uuid: "di1" }]);
    assert.deepEqual(lastCall(), ["/web/consentPersonalDataItem"]);
  });

  it("shows the server's reason, or a fixed sentence for a bare status text", () => {
    assert.equal(
      refusalMessage(new HttpError("Version 2026.1.0 is already used for Person", 400)),
      "Version 2026.1.0 is already used for Person",
    );
    assert.equal(
      refusalMessage(new HttpError("Bad Request", 400)),
      "The server refused this without a reason. Check the notice, then try again.",
    );
    assert.equal(refusalMessage(undefined), "The server refused this without a reason. Check the notice, then try again.");
  });

  it("knows the refusal for a copy someone else changed", () => {
    assert.isTrue(
      isStaleCopyRefusal(
        new HttpError("This notice was changed by someone else since you opened it. Reload it and make your change again", 400),
      ),
    );
    assert.isFalse(isStaleCopyRefusal(new HttpError("Bad Request", 400)));
  });

  it("reads the item-by-item problems of a refused save", () => {
    const problems = [{ elementType: "purpose", elementUuid: "p1", field: "detail", message: "Too long" }];
    assert.deepEqual(problemsOf(new HttpError("The notice can't be saved", 400, { message: "x", problems })), problems);
    assert.deepEqual(problemsOf(new HttpError("Bad Request", 400, "plain text")), []);
    assert.deepEqual(problemsOf(undefined), []);
  });
});
