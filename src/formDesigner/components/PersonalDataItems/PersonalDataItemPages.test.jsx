import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import { HttpError } from "react-admin";
import PersonalDataItemCreate from "./PersonalDataItemCreate";
import PersonalDataItemEdit from "./PersonalDataItemEdit";
import PersonalDataItemShow from "./PersonalDataItemShow";
import { httpClient } from "common/utils/httpClient";

const mockNavigate = jest.fn();
let mockUserInfo;
let mockParams = {};

jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn() },
}));
jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useParams: () => mockParams,
}));
jest.mock("react-redux", () => ({
  useSelector: (selector) => selector({ app: { userInfo: mockUserInfo } }),
}));
jest.mock("react-admin", () => ({
  ...jest.requireActual("react-admin"),
  Title: () => null,
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const CATALOGUE = "GET /web/consentTemplateSet/latest/options?locale=en";
const BASE = "/web/consentPersonalDataItem";
const editor = { privileges: [{ privilegeType: "EditConsentNotice" }] };
const viewer = { privileges: [] };
const NO_PRIVILEGE =
  "You need Edit consent notice to change personal data items.";

const catalogue = {
  lists: {
    dataItems: [
      {
        code: "FULL_NAME",
        label: "Full name",
        group: "IDENTITY",
        retired: false,
      },
      {
        code: "BLOOD_SUGAR",
        label: "Blood sugar",
        group: "HEALTH",
        retired: false,
      },
      {
        code: "RATION_CARD",
        label: "Ration card",
        group: "SOCIAL_AND_ECONOMIC",
        groupLabel: "Money and social life",
        retired: false,
      },
      {
        code: "CASTE",
        label: "Caste",
        group: "OLD_GROUP",
        retired: true,
        deprecatedIn: "notice.v2",
      },
    ],
  },
};
const hindi = { name: { text: "राशन दुकान", source: "Ration shop visits" } };
const ration = {
  uuid: "di1",
  name: "Ration shop visits",
  groupCode: "SOCIAL_AND_ECONOMIC",
  isSensitive: true,
  translations: { hi_IN: hindi },
  voided: false,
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
    if (key(url) === `GET ${BASE}/di1`) return { json: ration };
    return { json: {} };
  });
const sent = (method, url) => {
  const call = httpClient.fetchJson.mock.calls.find(
    ([u, options]) => u === url && options && options.method === method,
  );
  return call && JSON.parse(call[1].body);
};

const open = async (Page, userInfo = editor, params = {}) => {
  mockUserInfo = userInfo;
  mockParams = params;
  await act(async () => root.render(<Page />));
};
const text = () => container.textContent;
const input = (name) => container.querySelector(`[name="${name}"]`);
const button = (label) =>
  [...container.querySelectorAll("button")].find(
    (b) => b.textContent.trim() === label,
  );
const click = async (element) => act(async () => element.click());
const setValue = async (element, value) =>
  act(async () => {
    const prototype =
      element instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(
      element,
      value,
    );
    element.dispatchEvent(
      new Event(element instanceof HTMLSelectElement ? "change" : "input", {
        bubbles: true,
      }),
    );
  });
const groupChoices = () =>
  [...input("groupCode").querySelectorAll("option")]
    .map((o) => o.value)
    .filter(Boolean);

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

describe("Creating a personal data item", () => {
  it("the create page reached by address without the privilege is read-only", async () => {
    answer();
    await open(PersonalDataItemCreate, viewer);
    assert.include(text(), NO_PRIVILEGE);
    assert.isTrue(input("name").disabled);
    assert.isTrue(input("groupCode").disabled);
    assert.isTrue(input("isSensitive").disabled);
    assert.isUndefined(button("Save"));
  });

  it("offers the catalogue's current groups by name, and not retired ones", async () => {
    answer();
    await open(PersonalDataItemCreate);
    assert.deepEqual(groupChoices(), [
      "HEALTH",
      "IDENTITY",
      "SOCIAL_AND_ECONOMIC",
    ]);
    assert.include(
      input("groupCode").querySelector('[value="SOCIAL_AND_ECONOMIC"]')
        .textContent,
      "Money and social life",
    );
  });

  it("cannot be saved without a name and a group", async () => {
    answer();
    await open(PersonalDataItemCreate);
    assert.isTrue(button("Save").disabled);
    await setValue(input("name"), "  ");
    await setValue(input("groupCode"), "HEALTH");
    assert.isTrue(button("Save").disabled);
    await setValue(input("name"), "Ration shop visits");
    assert.isFalse(button("Save").disabled);
  });

  it("creates an item with its name, group and sensitivity, then opens its page", async () => {
    answer({
      [`POST ${BASE}`]: { ...ration, uuid: "new-1", translations: {} },
    });
    await open(PersonalDataItemCreate);
    await setValue(input("name"), " Ration shop visits ");
    await setValue(input("groupCode"), "SOCIAL_AND_ECONOMIC");
    await click(input("isSensitive"));
    await click(button("Save"));
    const body = sent("POST", BASE);
    assert.isString(body.uuid);
    delete body.uuid;
    assert.deepEqual(body, {
      name: "Ration shop visits",
      groupCode: "SOCIAL_AND_ECONOMIC",
      isSensitive: true,
    });
    expect(mockNavigate).toHaveBeenCalledWith(
      "/appdesigner/personalDataItem/new-1/show",
    );
  });

  it("shows the server's reason when the name is already used", async () => {
    answer({
      [`POST ${BASE}`]: new HttpError(
        "The name Ration shop visits is already used",
        409,
        {},
      ),
    });
    await open(PersonalDataItemCreate);
    await setValue(input("name"), "Ration shop visits");
    await setValue(input("groupCode"), "HEALTH");
    await click(button("Save"));
    assert.include(text(), "The name Ration shop visits is already used");
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("shows the server's reason when it has no released wording set", async () => {
    answer({
      [`POST ${BASE}`]: new HttpError(
        "No released consent template set",
        404,
        {},
      ),
    });
    await open(PersonalDataItemCreate);
    await setValue(input("name"), "Ration shop visits");
    await setValue(input("groupCode"), "HEALTH");
    await click(button("Save"));
    assert.include(text(), "No released consent template set");
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("says the wording isn't set up, and cannot save, while no wording set is released", async () => {
    answer({
      [CATALOGUE]: new HttpError(
        "Consent template set latest not found",
        404,
        {},
      ),
    });
    await open(PersonalDataItemCreate);
    assert.include(
      text(),
      "Avni's notice wording isn't set up on this server yet",
    );
    await setValue(input("name"), "Ration shop visits");
    assert.isTrue(button("Save").disabled);
  });
});

describe("Retrying a create", () => {
  it("sends the same uuid on every attempt from one form", async () => {
    answer({
      [`POST ${BASE}`]: new HttpError("Connection lost", 500, {}),
    });
    await open(PersonalDataItemCreate);
    await setValue(input("name"), "Ration shop visits");
    await setValue(input("groupCode"), "HEALTH");
    await click(button("Save"));
    await click(button("Save"));
    const posts = httpClient.fetchJson.mock.calls.filter(
      ([u, o]) => u === BASE && o && o.method === "POST",
    );
    assert.equal(posts.length, 2);
    const [first, second] = posts.map(([, o]) => JSON.parse(o.body).uuid);
    assert.isString(first);
    assert.notEqual(first, "");
    assert.equal(first, second);
  });
});

describe("Editing a personal data item", () => {
  it("sends no translations when the item has none stored, never null", async () => {
    answer({ [`GET ${BASE}/di1`]: { ...ration, translations: null } });
    await open(PersonalDataItemEdit, editor, { id: "di1" });
    await setValue(input("name"), "Ration shop trips");
    await click(button("Save"));
    const body = sent("PUT", `${BASE}/di1`);
    assert.notProperty(body, "translations");
  });

  it("ignores a reply for an item that is no longer the one opened", async () => {
    let lateReply;
    httpClient.fetchJson.mockImplementation(async (url, options = {}) => {
      if (key(url, options) === `GET ${BASE}/di1`)
        return new Promise((resolve) => (lateReply = resolve));
      if (key(url, options) === `GET ${BASE}/di2`)
        return { json: { ...ration, uuid: "di2", name: "HIV status" } };
      if (key(url) === CATALOGUE) return { json: catalogue };
      return { json: {} };
    });
    await open(PersonalDataItemEdit, editor, { id: "di1" });
    await open(PersonalDataItemEdit, editor, { id: "di2" });
    assert.equal(input("name").value, "HIV status");
    await act(async () => lateReply({ json: ration }));
    assert.equal(input("name").value, "HIV status");
  });

  it("the edit page reached by address without the privilege is read-only", async () => {
    answer();
    await open(PersonalDataItemEdit, viewer, { id: "di1" });
    assert.include(text(), NO_PRIVILEGE);
    assert.equal(input("name").value, "Ration shop visits");
    assert.isTrue(input("name").disabled);
    assert.isTrue(input("groupCode").disabled);
    assert.isTrue(input("isSensitive").disabled);
    assert.isUndefined(button("Save"));
  });

  it("shows the stored item", async () => {
    answer();
    await open(PersonalDataItemEdit, editor, { id: "di1" });
    assert.equal(input("name").value, "Ration shop visits");
    assert.equal(input("groupCode").value, "SOCIAL_AND_ECONOMIC");
    assert.isTrue(input("isSensitive").checked);
  });

  it("keeps showing a group the catalogue has since retired", async () => {
    answer({ [`GET ${BASE}/di1`]: { ...ration, groupCode: "OLD_GROUP" } });
    await open(PersonalDataItemEdit, editor, { id: "di1" });
    assert.equal(input("groupCode").value, "OLD_GROUP");
  });

  it("saves the change with its translations and sensitivity as read, then opens its page", async () => {
    answer({ [`PUT ${BASE}/di1`]: { ...ration, name: "Ration shop trips" } });
    await open(PersonalDataItemEdit, editor, { id: "di1" });
    await setValue(input("name"), "Ration shop trips");
    await click(button("Save"));
    assert.deepEqual(sent("PUT", `${BASE}/di1`), {
      name: "Ration shop trips",
      groupCode: "SOCIAL_AND_ECONOMIC",
      isSensitive: true,
      translations: { hi_IN: hindi },
    });
    expect(mockNavigate).toHaveBeenCalledWith(
      "/appdesigner/personalDataItem/di1/show",
    );
  });

  it("shows the server's reason when a save is refused", async () => {
    answer({
      [`PUT ${BASE}/di1`]: new HttpError(
        "The name HIV status is already used",
        409,
        {},
      ),
    });
    await open(PersonalDataItemEdit, editor, { id: "di1" });
    await setValue(input("name"), "HIV status");
    await click(button("Save"));
    assert.include(text(), "The name HIV status is already used");
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("shows the server's reason when the item cannot be read", async () => {
    answer({
      [`GET ${BASE}/di1`]: new HttpError(
        "Personal data item di1 not found",
        404,
        {},
      ),
    });
    await open(PersonalDataItemEdit, editor, { id: "di1" });
    assert.include(text(), "Personal data item di1 not found");
    assert.isUndefined(button("Save"));
  });

  it("cannot change a voided item", async () => {
    answer({ [`GET ${BASE}/di1`]: { ...ration, voided: true } });
    await open(PersonalDataItemEdit, editor, { id: "di1" });
    assert.include(text(), "This item is voided");
    assert.isTrue(input("name").disabled);
    assert.isUndefined(button("Save"));
  });
});

describe("Showing a personal data item", () => {
  it("shows its name, group and sensitivity", async () => {
    answer();
    await open(PersonalDataItemShow, viewer, { id: "di1" });
    assert.include(text(), "Ration shop visits");
    assert.include(text(), "Group: Money and social life");
    assert.include(text(), "Sensitive");
  });

  it("offers Edit only with the privilege, and opens the edit page under the app designer", async () => {
    answer();
    await open(PersonalDataItemShow, viewer, { id: "di1" });
    assert.isUndefined(button("Edit"));
    await open(PersonalDataItemShow, editor, { id: "di1" });
    await click(button("Edit"));
    expect(mockNavigate).toHaveBeenCalledWith(
      "/appdesigner/personalDataItem/di1",
    );
  });

  it("shows the server's reason when the item cannot be read", async () => {
    answer({
      [`GET ${BASE}/di1`]: new HttpError(
        "Personal data item di1 not found",
        404,
        {},
      ),
    });
    await open(PersonalDataItemShow, editor, { id: "di1" });
    assert.include(text(), "Personal data item di1 not found");
  });
});
