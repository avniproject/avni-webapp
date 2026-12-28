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
    assert.include(container.textContent, "DPDP Contact");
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

  it("puts each language's translations under a header that says how many are filled in", async () => {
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
    const header = container
      .querySelector('[data-language="hi_IN"]')
      .querySelector("[aria-expanded]");
    assert.include(header.textContent, "1 of 3 filled in");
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

// As PUT /organisationConfig answers it: the organisation config, carrying every setting after the merge.
const savedAs = (settings, status = 200) => ({
  status,
  data: { uuid: "organisation-config-uuid", organisationId: 1, settings },
});

describe("Saving the data protection contact", () => {
  it("saves only the contact key, with all seven fields", async () => {
    httpClient.put.mockResolvedValue(
      savedAs({ dataProtectionContact: storedContact }),
    );
    await openCard({
      enableComments: true,
      dataProtectionContact: storedContact,
    });
    await type(input("role"), "Grievance Officer");
    await click(button("Save"));
    expect(httpClient.put).toHaveBeenCalledTimes(1);
    const [url, body] = httpClient.put.mock.calls[0];
    assert.equal(url, "/organisationConfig");
    assert.deepEqual(Object.keys(body), ["settings"]);
    assert.deepEqual(Object.keys(body.settings), ["dataProtectionContact"]);
    assert.deepEqual(sentContact(), {
      ...storedContact,
      role: "Grievance Officer",
    });
  });

  it("trims each field before sending it", async () => {
    httpClient.put.mockResolvedValue(savedAs({}));
    await openCard({ dataProtectionContact: storedContact });
    await type(input("email"), "  privacy@swasthya.org ");
    await click(button("Save"));
    assert.equal(sentContact().email, "privacy@swasthya.org");
  });

  it("sends each translation with the English it was made from", async () => {
    httpClient.put.mockResolvedValue(savedAs({}));
    await openCard({
      languages: ["en", "hi_IN"],
      dataProtectionContact: storedContact,
    });
    await type(input("translations.hi_IN.role"), "डेटा संरक्षण अधिकारी");
    await click(button("Save"));
    assert.deepEqual(sentContact().translations, {
      hi_IN: {
        role: {
          text: "डेटा संरक्षण अधिकारी",
          source: "Data Protection Officer",
        },
      },
    });
  });

  it("keeps the English a translation was made from while its text is unchanged", async () => {
    httpClient.put.mockResolvedValue(savedAs({}));
    await openCard({
      languages: ["en", "hi_IN"],
      dataProtectionContact: {
        ...storedContact,
        translations: {
          hi_IN: { role: { text: "अधिकारी", source: "Officer" } },
        },
      },
    });
    await click(button("Save"));
    assert.deepEqual(sentContact().translations, {
      hi_IN: { role: { text: "अधिकारी", source: "Officer" } },
    });
  });

  it("leaves a blank translation out", async () => {
    httpClient.put.mockResolvedValue(savedAs({}));
    await openCard({
      languages: ["en", "hi_IN"],
      dataProtectionContact: storedContact,
    });
    await type(input("translations.hi_IN.role"), "   ");
    await click(button("Save"));
    assert.notProperty(sentContact(), "translations");
  });

  it("keeps translations for a language the organisation no longer uses", async () => {
    httpClient.put.mockResolvedValue(savedAs({}));
    const marathi = {
      role: { text: "अधिकारी", source: "Data Protection Officer" },
    };
    await openCard({
      languages: ["en"],
      dataProtectionContact: {
        ...storedContact,
        translations: { mr_IN: marathi },
      },
    });
    await click(button("Save"));
    assert.deepEqual(sentContact().translations, { mr_IN: marathi });
  });

  it("shows the contact the server saved, and says it is saved", async () => {
    const saved = { ...storedContact, role: "Grievance Officer" };
    httpClient.put.mockResolvedValue(
      savedAs({ enableComments: true, dataProtectionContact: saved }),
    );
    await openCard({ dataProtectionContact: storedContact });
    await type(input("role"), "Grievance Officer");
    await click(button("Save"));
    assert.equal(input("role").value, "Grievance Officer");
    assert.include(container.textContent, "Saved");
    expect(mockDispatch).toHaveBeenCalledWith({
      type: "setOrganisationConfig",
      organisationConfig: {
        enableComments: true,
        dataProtectionContact: saved,
      },
    });
  });

  it("treats the first save, which the server answers with 201, as saved", async () => {
    httpClient.put.mockResolvedValue(
      savedAs({ dataProtectionContact: storedContact }, 201),
    );
    await openCard({});
    for (const [field, value] of Object.entries(storedContact)) {
      await type(input(field), value);
    }
    await click(button("Save"));
    assert.include(container.textContent, "Saved");
    expect(mockDispatch).toHaveBeenCalled();
  });

  it("cannot be saved while a required field is blank", async () => {
    await openCard({});
    assert.isTrue(button("Save").disabled);
    await type(input("publicName"), "Swasthya Trust");
    assert.isTrue(button("Save").disabled);
  });

  it("cannot be saved once a required field is cleared", async () => {
    await openCard({ dataProtectionContact: storedContact });
    assert.isFalse(button("Save").disabled);
    await type(input("website"), "  ");
    assert.isTrue(button("Save").disabled);
    await click(button("Save"));
    expect(httpClient.put).not.toHaveBeenCalled();
  });

  it("shows the server's reason when the save is refused", async () => {
    httpClient.put.mockRejectedValue({
      message: "Request failed with status code 400",
      response: {
        status: 400,
        data: {
          message:
            "Data protection contact: website is not a valid web address",
        },
      },
    });
    await openCard({ dataProtectionContact: storedContact });
    await type(input("website"), "swasthya");
    await click(button("Save"));
    assert.include(
      container.textContent,
      "Data protection contact: website is not a valid web address",
    );
    assert.notInclude(container.textContent, "Saved");
    assert.equal(input("website").value, "swasthya");
  });

  it("shows what went wrong when the refusal carries no reason", async () => {
    httpClient.put.mockRejectedValue(new Error("Network Error"));
    await openCard({ dataProtectionContact: storedContact });
    await click(button("Save"));
    assert.include(container.textContent, "Network Error");
  });
});

describe("A translation that needs review", () => {
  const withHindiRole = (source) => ({
    languages: ["en", "hi_IN"],
    dataProtectionContact: {
      ...storedContact,
      translations: { hi_IN: { role: { text: "अधिकारी", source } } },
    },
  });
  const needsReview = (name) =>
    input(name)
      .closest("[data-translation]")
      .textContent.includes("Needs review");

  it("is marked when the English has changed since it was translated", async () => {
    await openCard(withHindiRole("Officer"));
    assert.isTrue(needsReview("translations.hi_IN.role"));
    assert.isFalse(needsReview("translations.hi_IN.publicName"));
  });

  it("is not marked while the English is the one it was made from", async () => {
    await openCard(withHindiRole("Data Protection Officer"));
    assert.isFalse(needsReview("translations.hi_IN.role"));
  });

  it("is marked as soon as the English is edited", async () => {
    await openCard(withHindiRole("Data Protection Officer"));
    await type(input("role"), "Grievance Officer");
    assert.isTrue(needsReview("translations.hi_IN.role"));
  });
});

describe("Data protection contact card, when the load or save goes astray", () => {
  it("shows the server's reason and no form when the settings cannot be read", async () => {
    httpClient.fetchJson.mockRejectedValue(
      Object.assign(new Error("x"), {
        response: { data: { message: "Settings are unavailable" } },
      }),
    );
    await act(async () =>
      root.render(
        <DataProtectionContact
          hasEditPrivilege={true}
          dataDeletedIndicator={false}
        />,
      ),
    );
    assert.include(container.textContent, "Settings are unavailable");
    assert.isUndefined(button("Save"));
    assert.equal(inputs().length, 0);
  });

  it("a save reply that arrives after a newer load does not overwrite it", async () => {
    const load = (contact) => ({
      status: 200,
      json: { organisationConfig: { dataProtectionContact: contact } },
    });
    httpClient.fetchJson.mockResolvedValue(load(storedContact));
    let lateReply;
    httpClient.put.mockImplementation(
      () => new Promise((resolve) => (lateReply = resolve)),
    );
    const render = (indicator) =>
      act(async () =>
        root.render(
          <DataProtectionContact
            hasEditPrivilege={true}
            dataDeletedIndicator={indicator}
          />,
        ),
      );
    await render(false);
    await click(button("Save"));
    httpClient.fetchJson.mockResolvedValue(
      load({ ...storedContact, publicName: "Newer Trust" }),
    );
    await render(true);
    assert.equal(input("publicName").value, "Newer Trust");
    await act(async () =>
      lateReply({
        status: 200,
        data: {
          settings: {
            dataProtectionContact: { ...storedContact, publicName: "Old save" },
          },
        },
      }),
    );
    assert.equal(input("publicName").value, "Newer Trust");
  });
});

describe("The hint about what field staff are called", () => {
  const HINT =
    'One word or phrase for one person, as beneficiaries would say it, such as "health worker".';
  const preview = () => container.querySelector("[data-staff-preview]");

  it("asks for one person's name, and shows what the notice will say as it is typed", async () => {
    await openCard({ dataProtectionContact: storedContact });
    assert.include(container.textContent, HINT);
    assert.equal(
      preview().textContent,
      'The notice will say: "tell your ASHA worker"',
    );
    await type(input("staffTerm"), " health worker ");
    assert.equal(
      preview().textContent,
      'The notice will say: "tell your health worker"',
    );
    await type(input("staffTerm"), "  ");
    assert.isNull(preview());
    assert.include(container.textContent, HINT);
  });

  it("leaves whatever is typed as it is, and lets it be saved", async () => {
    httpClient.put.mockResolvedValue({ status: 200, data: { settings: {} } });
    await openCard({ dataProtectionContact: storedContact });
    await type(input("staffTerm"), "employees");
    await click(button("Save"));
    assert.equal(sentContact().staffTerm, "employees");
  });

  it("gives a short hint under each language's word too, and under no other field", async () => {
    await openCard({
      languages: ["en", "hi_IN"],
      dataProtectionContact: storedContact,
    });
    const translated = (field) =>
      container.querySelector(`[data-translation="hi_IN.${field}"]`)
        .textContent;
    const hint =
      "One word or phrase for one person, as beneficiaries would say it in Hindi.";
    assert.include(translated("staffTerm"), hint);
    assert.notInclude(translated("role"), "One word or phrase");
  });
});
