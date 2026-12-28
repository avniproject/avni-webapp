import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import { HttpError } from "react-admin";
import PersonalDataItems from "./PersonalDataItems";
import { httpClient } from "common/utils/httpClient";

const mockNavigate = jest.fn();
let mockUserInfo;

jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn() },
}));
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }));
jest.mock("react-redux", () => ({
  useSelector: (selector) => selector({ app: { userInfo: mockUserInfo } }),
}));
jest.mock("react-admin", () => ({
  ...jest.requireActual("react-admin"),
  Title: () => null,
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const CATALOGUE = "GET /web/consentTemplateSet/latest/options?locale=en";
const OWN = "GET /web/consentPersonalDataItem";
const editor = { privileges: [{ privilegeType: "EditConsentNotice" }] };
const viewer = { privileges: [{ privilegeType: "EditSubjectType" }] };

const catalogue = {
  templateSet: { uuid: "set-v1", name: "notice.v1", status: "released" },
  locale: "en",
  lists: {
    dataItems: [
      {
        code: "FULL_NAME",
        label: "Full name",
        group: "IDENTITY",
        groupLabel: "Who the person is",
        retired: false,
        deprecatedIn: null,
      },
      {
        code: "BLOOD_SUGAR",
        label: "Blood sugar readings",
        group: "HEALTH",
        retired: false,
        deprecatedIn: null,
      },
      {
        code: "CASTE",
        label: "Caste certificate",
        group: "SOCIAL_AND_ECONOMIC",
        retired: true,
        deprecatedIn: "notice.v2",
      },
    ],
  },
};
const ration = {
  uuid: "di1",
  name: "Ration shop visits",
  groupCode: "SOCIAL_AND_ECONOMIC",
  isSensitive: false,
  translations: {},
  voided: false,
};
const hiv = {
  ...ration,
  uuid: "di2",
  name: "HIV status",
  groupCode: "HEALTH",
  isSensitive: true,
};

let container;
let root;

const key = (url, options = {}) => `${options.method || "GET"} ${url}`;
const answer = (routes = {}) =>
  httpClient.fetchJson.mockImplementation(async (url, options = {}) => {
    const route = routes[key(url, options)];
    if (route instanceof Error) throw route;
    if (route !== undefined) return { json: route };
    if (key(url) === CATALOGUE) return { json: catalogue };
    if (key(url) === OWN) return { json: [ration, hiv] };
    return { json: {} };
  });
const calls = () =>
  httpClient.fetchJson.mock.calls.map(([url, options]) => key(url, options));

const open = async (userInfo = editor) => {
  mockUserInfo = userInfo;
  await act(async () => root.render(<PersonalDataItems />));
};
const text = () => container.textContent;
const section = (name) => container.querySelector(`[data-section="${name}"]`);
const rowOf = (name) =>
  [...container.querySelectorAll("tbody tr")].find((r) =>
    r.textContent.includes(name),
  );
const button = (label, within = container) =>
  [...within.querySelectorAll("button")].find(
    (b) =>
      b.textContent.trim() === label || b.getAttribute("aria-label") === label,
  );
const click = async (element) => act(async () => element.click());

beforeEach(() => {
  httpClient.fetchJson.mockReset();
  mockNavigate.mockReset();
  window.confirm = jest.fn(() => true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("Personal Data Items", () => {
  it("lists Avni's catalogue and the organisation's items with their groups", async () => {
    answer();
    await open();
    assert.include(section("catalogue").textContent, "Full name");
    assert.include(rowOf("Full name").textContent, "Who the person is");
    // No name in the wording set: the code in plain words.
    assert.include(rowOf("Blood sugar readings").textContent, "Health");
    assert.include(section("own").textContent, "Ration shop visits");
    assert.include(
      rowOf("Ration shop visits").textContent,
      "Social and economic",
    );
    assert.include(rowOf("HIV status").textContent, "Health");
    assert.include(rowOf("HIV status").textContent, "Sensitive");
  });

  it("offers nothing to change in Avni's catalogue", async () => {
    answer();
    await open();
    assert.lengthOf(section("catalogue").querySelectorAll("button"), 0);
  });

  it("marks a retired catalogue item as retired", async () => {
    answer();
    await open();
    assert.include(rowOf("Caste certificate").textContent, "retired");
    assert.notInclude(rowOf("Full name").textContent, "retired");
  });

  it("links each of the organisation's items to its page under the app designer", async () => {
    answer();
    await open();
    assert.equal(
      rowOf("Ration shop visits").querySelector("a").getAttribute("href"),
      "#/appdesigner/personalDataItem/di1/show",
    );
  });

  it("still lists the organisation's items when no wording set is released", async () => {
    answer({
      [CATALOGUE]: new HttpError(
        "Consent template set latest not found",
        404,
        {},
      ),
    });
    await open();
    assert.include(
      text(),
      "Avni's notice wording isn't set up on this server yet",
    );
    assert.include(section("own").textContent, "Ration shop visits");
  });

  it("cannot add an item while no wording set is released", async () => {
    answer({
      [CATALOGUE]: new HttpError(
        "Consent template set latest not found",
        404,
        {},
      ),
    });
    await open();
    assert.isTrue(button("New").disabled);
  });

  it("shows why the catalogue could not be read, and still lists the organisation's items", async () => {
    answer({
      [CATALOGUE]: new HttpError(
        "Consent template set notice.v1 has no en wording. It has: hi_IN",
        400,
        {},
      ),
    });
    await open();
    assert.include(
      text(),
      "Consent template set notice.v1 has no en wording. It has: hi_IN",
    );
    assert.include(section("own").textContent, "Ration shop visits");
  });

  it("shows why the organisation's items could not be read, and still lists the catalogue", async () => {
    answer({ [OWN]: new HttpError("You do not have the privilege", 403, {}) });
    await open();
    assert.include(text(), "You do not have the privilege");
    assert.include(section("catalogue").textContent, "Full name");
  });

  it("opens a new item at the create page under the app designer", async () => {
    answer();
    await open();
    await click(button("New"));
    expect(mockNavigate).toHaveBeenCalledWith(
      "/appdesigner/personalDataItem/create",
    );
  });

  it("opens an item's edit page under the app designer", async () => {
    answer();
    await open();
    await click(button("Edit", rowOf("Ration shop visits")));
    expect(mockNavigate).toHaveBeenCalledWith(
      "/appdesigner/personalDataItem/di1",
    );
  });

  it("offers no New, Edit or Void without Edit consent notice", async () => {
    answer();
    await open(viewer);
    assert.include(section("own").textContent, "Ration shop visits");
    assert.isUndefined(button("New"));
    assert.isUndefined(button("Edit"));
    assert.isUndefined(button("Void"));
  });

  it("asks before voiding, voids only on yes, and lists the items again", async () => {
    answer();
    await open();
    answer({ [OWN]: [hiv] });
    await click(button("Void", rowOf("Ration shop visits")));
    expect(window.confirm).toHaveBeenCalledWith(
      "Void Ration shop visits? It will no longer be offered for new purposes.",
    );
    assert.include(calls(), "DELETE /web/consentPersonalDataItem/di1");
    assert.isUndefined(rowOf("Ration shop visits"));
    // Voiding stays on the list; it does not navigate.
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("does not void when the confirmation is cancelled", async () => {
    answer();
    await open();
    window.confirm = jest.fn(() => false);
    await click(button("Void", rowOf("Ration shop visits")));
    assert.notInclude(calls(), "DELETE /web/consentPersonalDataItem/di1");
    assert.isDefined(rowOf("Ration shop visits"));
  });

  it("shows the server's reason when voiding is refused", async () => {
    answer({
      "DELETE /web/consentPersonalDataItem/di1": new HttpError(
        "Personal data item di1 not found",
        404,
        {},
      ),
    });
    await open();
    await click(button("Void", rowOf("Ration shop visits")));
    assert.include(text(), "Personal data item di1 not found");
  });
});

describe("Voiding while a void is pending", () => {
  it("sends no second DELETE and disables that row's Void", async () => {
    let finish;
    httpClient.fetchJson.mockImplementation(async (url, options = {}) => {
      if (key(url, options) === "DELETE /web/consentPersonalDataItem/di1")
        return new Promise((resolve) => (finish = resolve));
      if (key(url) === CATALOGUE) return { json: catalogue };
      if (key(url) === OWN) return { json: [ration, hiv] };
      return { json: {} };
    });
    await open();
    const voidButton = button("Void", rowOf("Ration shop visits"));
    await click(voidButton);
    await click(voidButton);
    const deletes = calls().filter((c) => c.startsWith("DELETE"));
    assert.equal(deletes.length, 1);
    assert.isTrue(button("Void", rowOf("Ration shop visits")).disabled);
    assert.isFalse(button("Void", rowOf("HIV status")).disabled);
    await act(async () => finish({ json: {} }));
  });
});
