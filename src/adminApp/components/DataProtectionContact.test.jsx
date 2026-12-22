import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import { DataProtectionContact } from "./DataProtectionContact";
import { httpClient } from "common/utils/httpClient";

jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn(), put: jest.fn() },
}));
// rootApp/ducks loads the Cognito and Keycloak sessions; the card only needs this one action.
jest.mock("../../rootApp/ducks", () => ({
  setOrganisationConfig: (organisationConfig) => ({
    type: "setOrganisationConfig",
    organisationConfig,
  }),
}));
const mockDispatch = jest.fn();
jest.mock("react-redux", () => ({ useDispatch: () => mockDispatch }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const storedContact = {
  publicName: "Swasthya Trust",
  role: "Data Protection Officer",
  name: "Asha Rao",
  phone: "9876543210",
  email: "privacy@swasthya.org",
  website: "https://swasthya.org",
  staffTerm: "ASHA worker",
};

let container;
let root;

// As GET /web/organisationConfig answers it.
const openCard = async (settings, { hasEditPrivilege = true } = {}) => {
  httpClient.fetchJson.mockResolvedValue({
    status: 200,
    json: {
      organisationConfig: settings,
      conceptList: [],
      isNewImplementation: false,
    },
  });
  await act(async () =>
    root.render(
      <DataProtectionContact
        hasEditPrivilege={hasEditPrivilege}
        dataDeletedIndicator={false}
      />,
    ),
  );
};

const input = (name) => container.querySelector(`input[name="${name}"]`);
const inputs = () => [...container.querySelectorAll("input")];
const button = (label) =>
  [...container.querySelectorAll("button")].find(
    (b) => b.textContent.trim() === label,
  );
const click = async (element) => act(async () => element.click());
const type = async (element, value) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
const sentContact = () =>
  httpClient.put.mock.calls[0][1].settings.dataProtectionContact;

beforeEach(() => {
  httpClient.fetchJson.mockReset();
  httpClient.put.mockReset();
  mockDispatch.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("Data protection contact card", () => {
  it("reads the organisation's settings", async () => {
    await openCard({ dataProtectionContact: storedContact });
    expect(httpClient.fetchJson).toHaveBeenCalledWith(
      "/web/organisationConfig",
    );
    assert.include(container.textContent, "Data protection contact");
  });

  it("shows the stored contact", async () => {
    await openCard({ dataProtectionContact: storedContact });
    Object.entries(storedContact).forEach(([field, value]) =>
      assert.equal(input(field).value, value, field),
    );
  });

  it("labels each field", async () => {
    await openCard({ dataProtectionContact: storedContact });
    [
      "Public name",
      "Role",
      "Contact name",
      "Phone",
      "Email",
      "Website",
      "What field staff are called",
    ].forEach((label) => assert.include(container.textContent, label));
  });

  it("shows a translation field for each organisation language other than English", async () => {
    await openCard({
      languages: ["en", "hi_IN", "ka_IN"],
      dataProtectionContact: storedContact,
    });
    ["publicName", "role", "staffTerm"].forEach((field) => {
      assert.isNotNull(input(`translations.hi_IN.${field}`), field);
      assert.isNotNull(input(`translations.ka_IN.${field}`), field);
    });
    assert.isNull(container.querySelector('input[name^="translations.en."]'));
    assert.isNull(input("translations.hi_IN.name"));
  });

  it("shows the stored translation text", async () => {
    await openCard({
      languages: ["en", "hi_IN"],
      dataProtectionContact: {
        ...storedContact,
        translations: {
          hi_IN: {
            role: { text: "अधिकारी", source: "Data Protection Officer" },
          },
        },
      },
    });
    assert.equal(input("translations.hi_IN.role").value, "अधिकारी");
    assert.equal(input("translations.hi_IN.publicName").value, "");
  });

  it("is read-only without Edit organisation configuration", async () => {
    await openCard(
      { languages: ["en", "hi_IN"], dataProtectionContact: storedContact },
      { hasEditPrivilege: false },
    );
    assert.isAbove(inputs().length, 7);
    inputs().forEach((i) => assert.isTrue(i.disabled, i.name));
    assert.isUndefined(button("Save"));
  });

  it("is empty for an organisation with no contact yet", async () => {
    await openCard({ languages: ["en"] });
    [
      "publicName",
      "role",
      "name",
      "phone",
      "email",
      "website",
      "staffTerm",
    ].forEach((field) => assert.equal(input(field).value, "", field));
  });
});
