import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import FormSettings from "./FormSettings";
import { httpClient } from "common/utils/httpClient";

/**
 * avniproject/avni-webapp#1872 - mapping a Consent or Consent withdrawal form on the form settings screen.
 *
 * Both attach to a subject type only, never go through approval (avniproject/avni-server#1143), and a subject
 * type holds one of each. A second form on a subject type that already has one is refused by the server with
 * 400 {message} (FormController, avni-server 19.0), which the screen shows as the sentence.
 */

jest.mock("common/utils/httpClient", () => ({
  httpClient: { get: jest.fn(), put: jest.fn() },
}));
jest.mock("react-router-dom", () => ({
  useParams: () => ({ id: "f-consent" }),
}));
jest.mock("react-admin", () => ({ Title: () => null }));
// The real ToolTip fetches its text on mount, and setupTests makes fetch a bare jest.fn().
jest.mock("../../common/components/ToolTip", () => ({ ToolTip: () => null }));
// Stands in for the copy button so a test can read what it would copy.
jest.mock("react-copy-to-clipboard/lib/Component", () => ({
  CopyToClipboard: ({ text, children }) =>
    require("react").createElement(
      "span",
      { "data-copy-text": typeof text === "string" ? text : "NOT A STRING" },
      children,
    ),
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const PERSON = {
  uuid: "st-person",
  type: "Person",
  operationalSubjectTypeName: "Person",
};
const SHOP = {
  uuid: "st-individual",
  type: "Individual",
  operationalSubjectTypeName: "Shop",
};
const SHG = {
  uuid: "st-group",
  type: "Group",
  operationalSubjectTypeName: "SHG",
};
const HOUSEHOLD = {
  uuid: "st-household",
  type: "Household",
  operationalSubjectTypeName: "Household",
};

const savedMapping = (uuid, subjectTypeUUID) => ({
  uuid,
  formUUID: "f-consent",
  subjectTypeUUID,
  programUUID: null,
  encounterTypeUUID: null,
  enableApproval: false,
});

let container;
let root;

const open = async (formType, mappings = []) => {
  httpClient.get.mockImplementation(async (url) => {
    if (url === "/forms/export?formUUID=f-consent")
      return { data: { uuid: "f-consent", name: "Person consent", formType } };
    if (url === "/web/operationalModules")
      return {
        data: {
          formMappings: mappings,
          subjectTypes: [PERSON, SHOP, SHG, HOUSEHOLD],
          programs: [{ uuid: "p-1", operationalProgramName: "Pregnancy" }],
          encounterTypes: [{ uuid: "et-1", name: "Visit" }],
          taskTypes: [],
        },
      };
    throw new Error(`unexpected GET ${url}`);
  });
  await act(async () => root.render(<FormSettings />));
};

const text = () => container.textContent;
const buttonNamed = (name) =>
  [...container.querySelectorAll("button")].find(
    (button) => button.textContent.trim() === name,
  );
const click = async (element) =>
  act(async () =>
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true })),
  );
const subjectTypePickers = () =>
  [...container.querySelectorAll('input[name="subjectTypeUuid"]')].map(
    (input) => input.parentElement.querySelector('[role="combobox"]'),
  );
const openPicker = async (combobox) =>
  act(async () =>
    combobox.dispatchEvent(
      new window.MouseEvent("mousedown", { bubbles: true, button: 0 }),
    ),
  );
const offeredOptions = () => [
  ...document.body.querySelectorAll('[role="listbox"] [role="option"]'),
];
const choose = async (combobox, label) => {
  await openPicker(combobox);
  const option = offeredOptions().find(
    (element) => element.textContent === label,
  );
  assert.isDefined(option, `${label} is not offered`);
  await click(option);
};
const save = async () => click(buttonNamed("SAVE"));
const lastPutBody = () => httpClient.put.mock.calls.at(-1)[1];

beforeEach(() => {
  httpClient.get.mockReset();
  httpClient.put.mockReset();
  httpClient.put.mockResolvedValue({ status: 200, data: {} });
  window.confirm = jest.fn(() => true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

describe.each(["Consent", "ConsentWithdrawal"])(
  "FormSettings for a %s form",
  (formType) => {
    it("offers only the subject type picker", async () => {
      await open(formType, [savedMapping("m-1", PERSON.uuid)]);

      assert.include(text(), "Subject Type");
      assert.notInclude(text(), "Program Name");
      assert.notInclude(text(), "Encounter Type");
      assert.lengthOf(subjectTypePickers(), 1);
    });

    it("offers only Person and Individual subject types", async () => {
      await open(formType);
      await click(buttonNamed("Add mapping"));

      await openPicker(subjectTypePickers()[0]);

      assert.deepEqual(
        offeredOptions().map((option) => option.textContent),
        ["Person", "Shop"],
      );
    });

    it("hides Enable Approval and sends it off, with no programme or visit type", async () => {
      await open(formType);
      await click(buttonNamed("Add mapping"));
      assert.isNull(container.querySelector('input[name="Enable Approval"]'));
      assert.notInclude(text(), "Enable Approval");

      await choose(subjectTypePickers()[0], "Person");
      await save();

      assert.equal(httpClient.put.mock.calls.length, 1);
      assert.equal(
        httpClient.put.mock.calls[0][0],
        "/web/forms/f-consent/metadata",
      );
      const [mapping] = lastPutBody().formMappings;
      assert.equal(mapping.subjectTypeUuid, PERSON.uuid);
      assert.isFalse(mapping.enableApproval);
      assert.isNull(mapping.programUuid);
      assert.isNull(mapping.encounterTypeUuid);
      assert.equal(lastPutBody().formType, formType);
    });

    it("refuses a mapping with no subject type, with the message other subject-level forms show", async () => {
      await open(formType);
      await click(buttonNamed("Add mapping"));

      await save();

      assert.include(text(), "Please select subject type.");
      assert.equal(httpClient.put.mock.calls.length, 0);
    });

    // The picker hides a subject type another row already uses, so only a form loaded with two such rows reaches
    // the message.
    it("refuses two rows on the same subject type with the duplicate message", async () => {
      await open(formType, [
        savedMapping("m-1", PERSON.uuid),
        savedMapping("m-2", PERSON.uuid),
        savedMapping("m-3", SHOP.uuid),
      ]);
      const deleteButtons = container.querySelectorAll(
        'button[aria-label="delete"]',
      );
      await click(deleteButtons[2]);

      await save();

      assert.include(text(), "Same mapping already exists");
      assert.equal(httpClient.put.mock.calls.length, 0);
    });

    it("shows the server's reason when another form already holds the subject type, and copies that sentence", async () => {
      const reason =
        "Person consent is already attached to the subject type Person, and a combination can hold only one form of a type.";
      httpClient.put.mockRejectedValue({
        response: { status: 400, data: { message: reason } },
      });
      await open(formType);
      await click(buttonNamed("Add mapping"));
      await choose(subjectTypePickers()[0], "Person");

      await save();

      const errorLine = [...container.querySelectorAll("li")].find(
        (li) => li.style.color === "red",
      );
      assert.isDefined(errorLine);
      assert.equal(errorLine.textContent, reason);
      assert.equal(
        container
          .querySelector("[data-copy-text]")
          .getAttribute("data-copy-text"),
        reason,
      );
    });
  },
);
