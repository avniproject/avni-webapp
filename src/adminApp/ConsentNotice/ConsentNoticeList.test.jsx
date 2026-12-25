import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import { HttpError } from "react-admin";
import ConsentNoticeList from "./ConsentNoticeList";
import { httpClient } from "common/utils/httpClient";
import { HOUSEHOLD, PERSON, VILLAGE, operationalModules } from "./fixtures";

const mockNavigate = jest.fn();

jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn() },
}));
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }));
jest.mock("react-admin", () => ({
  ...jest.requireActual("react-admin"),
  Title: () => null,
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const MODULES = "GET /web/operationalModules/";
const versionsOf = (uuid) =>
  `GET /web/consentNoticeVersion?subjectTypeUuid=${uuid}`;
const summary = (overrides) => ({
  uuid: "v1",
  subjectTypeUuid: PERSON,
  status: "live",
  versionLabel: "2026.1.0",
  versionOrder: 1,
  version: 1,
  ...overrides,
});

let container;
let root;

const answer = (routes) =>
  httpClient.fetchJson.mockImplementation(async (url, options = {}) => {
    const key = `${options.method || "GET"} ${url}`;
    if (!(key in routes)) throw new Error(`unexpected call ${key}`);
    const reply = routes[key];
    if (reply instanceof Error) throw reply;
    return { json: reply };
  });

const open = async () => act(async () => root.render(<ConsentNoticeList />));
const rowOf = (uuid) =>
  container.querySelector(`tr[data-subject-type="${uuid}"]`);
const rowText = (uuid) =>
  [...rowOf(uuid).querySelectorAll("td")]
    .map((cell) => cell.textContent.trim())
    .filter(Boolean)
    .join(" · ");

beforeEach(() => {
  httpClient.fetchJson.mockReset();
  mockNavigate.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("ConsentNoticeList", () => {
  it("lists each subject type with its live version and whether a draft exists", async () => {
    answer({
      [MODULES]: operationalModules(),
      [versionsOf(PERSON)]: [
        summary({
          uuid: "v2",
          status: "draft",
          versionLabel: null,
          versionOrder: 2,
        }),
        summary(),
      ],
      [versionsOf(HOUSEHOLD)]: [],
    });
    await open();
    assert.equal(rowText(PERSON), "Person · 2026.1.0 · Draft");
    assert.equal(rowText(HOUSEHOLD), "Household · No notice");
  });

  it("shows the live version, never a replaced one", async () => {
    answer({
      [MODULES]: operationalModules(),
      [versionsOf(PERSON)]: [
        summary({ uuid: "v2", versionLabel: "2026.2.0", versionOrder: 2 }),
        summary({ status: "superseded" }),
      ],
      [versionsOf(HOUSEHOLD)]: [
        summary({ uuid: "h1", status: "superseded", versionLabel: "2026.1.0" }),
      ],
    });
    await open();
    assert.equal(rowText(PERSON), "Person · 2026.2.0");
    assert.equal(rowText(HOUSEHOLD), "Household · No notice");
  });

  it("opens a subject type's notice at its full address", async () => {
    answer({
      [MODULES]: operationalModules(),
      [versionsOf(PERSON)]: [],
      [versionsOf(HOUSEHOLD)]: [],
    });
    await open();
    const link = rowOf(PERSON).querySelector("a");
    assert.equal(
      link.getAttribute("href"),
      `#/appdesigner/consentNotice/${PERSON}`,
    );
  });

  it("shows the server's reason on the row whose versions could not be read", async () => {
    answer({
      [MODULES]: operationalModules(),
      [versionsOf(PERSON)]: new HttpError(
        "Subject type st-person not found",
        404,
      ),
      [versionsOf(HOUSEHOLD)]: [],
    });
    await open();
    assert.equal(rowText(PERSON), "Person · Subject type st-person not found");
    assert.equal(rowText(HOUSEHOLD), "Household · No notice");
  });

  it("lists only Person and Individual subject types, and asks nothing about the others", async () => {
    answer({
      [MODULES]: operationalModules(),
      [versionsOf(PERSON)]: [],
      [versionsOf(HOUSEHOLD)]: [],
    });
    await open();
    assert.isNull(rowOf(VILLAGE));
    assert.notInclude(container.textContent, "Village");
    assert.isOk(rowOf(PERSON));
  });

  it("says consent notices are only for Person and Individual when there is no such subject type", async () => {
    answer({
      [MODULES]: {
        ...operationalModules(),
        subjectTypes: [{ uuid: VILLAGE, name: "Village", type: "Group" }],
      },
    });
    await open();
    assert.include(
      container.textContent,
      "Consent notices are only for Person and Individual subject types.",
    );
  });

  it("shows the reason when the subject types could not be read", async () => {
    answer({ [MODULES]: new HttpError("Forbidden", 403) });
    await open();
    assert.include(
      container.textContent,
      "The server refused this without a reason. Check the notice, then try again.",
    );
  });
});
