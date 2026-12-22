import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import SubjectTypeEdit from "./SubjectTypeEdit";
import { httpClient } from "common/utils/httpClient";
import { saveConsentSwitch } from "./ConsentSwitchApi";

/**
 * avniproject/avni-webapp#1872 - the page's Save and the consent switch stay apart.
 *
 * The switch saves through its own call. The page's Save is left exactly as it was: it makes no consent call and
 * sends the same body it always has, carrying whatever consent values the page holds. avni-server keeps the stored
 * consent values whatever that body says (avniproject/avni-server#1145), so an old copy of this page cannot switch
 * consent off. #1145 has to be on the server before this ships.
 */

jest.mock("common/utils/httpClient", () => ({
  httpClient: { get: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));
jest.mock("./ConsentSwitchApi", () => ({
  ...jest.requireActual("./ConsentSwitchApi"),
  saveConsentSwitch: jest.fn(),
}));
jest.mock("./effects", () => ({
  useFormMappings: () => {},
  useLocationType: () => {},
}));
jest.mock("../service/MessageService", () => ({
  getMessageRules: jest.fn(),
  getMessageTemplates: jest.fn(),
  saveMessageRules: jest.fn(() => Promise.resolve()),
}));
jest.mock(
  "../../formDesigner/components/MessageRule/MessageRules",
  () => () => null,
);
jest.mock("./EditSubjectTypeFields", () => () => null);
jest.mock("../../common/utils/S3Client", () => ({
  MediaFolder: { ICONS: "icons" },
  uploadImage: jest.fn(() => Promise.resolve(["icon-key", null])),
}));
jest.mock("../../common/components/ToolTip", () => ({ ToolTip: () => null }));
jest.mock("react-admin", () => ({
  Title: () => null,
  useNotify: () => jest.fn(),
}));
jest.mock("react-redux", () => ({
  useSelector: (selector) => selector({ app: { organisationConfig: {} } }),
}));
jest.mock("react-router-dom", () => ({
  useParams: () => ({ id: "7" }),
  useNavigate: () => jest.fn(),
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SAVED = {
  id: 7,
  uuid: "st-person",
  name: "Person",
  type: "Person",
  active: true,
  organisationId: 1,
  subjectTypeOrganisationId: 1,
  voided: false,
  group: false,
  household: false,
  groupRoles: [],
  shouldSyncByLocation: true,
  locationTypeUUIDs: [],
  settings: {
    displayRegistrationDetails: true,
    displayPlannedEncounters: false,
  },
};

const REPLY = {
  consentRequired: true,
  consentSwitchedOnDateTime: "2026-12-22T08:30:00.000Z",
  minorGuardianAllowed: false,
  disabilityGuardianAllowed: false,
};

let container;
let root;

const open = async () => {
  httpClient.get.mockImplementation(async (url) => {
    if (url === "/web/subjectType/7")
      return { data: JSON.parse(JSON.stringify(SAVED)) };
    throw new Error(`unexpected GET ${url}`);
  });
  await act(async () => root.render(<SubjectTypeEdit />));
};
const control = (name) => container.querySelector(`input[name="${name}"]`);
const click = async (element) => act(async () => element.click());
const savePage = async () =>
  click(
    [...container.querySelectorAll("button")].find(
      (button) => button.textContent.trim() === "SAVE",
    ),
  );

// Opens the page, changes Unique Name, optionally turns consent on, and saves. Returns what the page's Save sent.
const saveWith = async ({ turnConsentOn }) => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  httpClient.put.mockReset();
  httpClient.put.mockResolvedValue({ status: 200, data: {} });
  await open();
  if (turnConsentOn)
    await click(control("Ask for consent before registration"));
  await click(control("Unique Name"));
  await savePage();
  const calls = httpClient.put.mock.calls;
  await act(async () => root.unmount());
  container.remove();
  return calls;
};

beforeEach(() => {
  saveConsentSwitch.mockReset();
  saveConsentSwitch.mockResolvedValue(REPLY);
});

describe("SubjectTypeEdit page save and the consent switch", () => {
  it("turning consent on then saving the page makes no second consent call and saves the page through its usual route", async () => {
    const withoutConsent = await saveWith({ turnConsentOn: false });
    assert.equal(saveConsentSwitch.mock.calls.length, 0);

    const withConsent = await saveWith({ turnConsentOn: true });

    assert.equal(
      saveConsentSwitch.mock.calls.length,
      1,
      "only the switch's own call",
    );
    assert.lengthOf(withConsent, 1);
    assert.equal(withConsent[0][0], "/web/subjectType/7");
    assert.lengthOf(withoutConsent, 1);
    assert.equal(withoutConsent[0][0], "/web/subjectType/7");

    const [, before] = withoutConsent[0];
    const [, after] = withConsent[0];
    assert.isTrue(after.uniqueName);
    // The body is the one the page always sent; only the settings it holds now carry the stored consent values.
    assert.deepEqual(
      { ...after, settings: undefined },
      { ...before, settings: undefined },
    );
    assert.deepEqual(after.settings, { ...before.settings, ...REPLY });
  });
});
