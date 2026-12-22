import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import { OrganisationDetail } from "./OrganisationDetail";

jest.mock("./components/OrgSettings", () => ({
  OrgSettings: () =>
    require("react").createElement("div", { "data-org-settings": true }),
}));
jest.mock("./components/DataProtectionContact", () => ({
  DataProtectionContact: ({ hasEditPrivilege }) =>
    require("react").createElement("div", {
      "data-protection-contact": true,
      "data-has-edit-privilege": String(hasEditPrivilege),
    }),
}));
jest.mock("./components/DeleteData", () => ({ DeleteData: () => null }));
jest.mock("../common/service/OrganisationService", () => ({
  __esModule: true,
  default: { getApplicableOrganisation: jest.fn(() => Promise.resolve(null)) },
}));
jest.mock("../common/components/DocumentationContainer", () => ({
  DocumentationContainer: ({ children }) => children,
}));
jest.mock("react-admin", () => ({ Title: () => null }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const open = async (hasEditPrivilege) =>
  act(async () =>
    root.render(
      <OrganisationDetail
        organisation={{ name: "Org", id: 1 }}
        hasEditPrivilege={hasEditPrivilege}
      />,
    ),
  );
const card = () => container.querySelector("[data-protection-contact]");

describe("Organisation Details", () => {
  it("shows the data protection contact card after the organisation settings", async () => {
    await open(true);
    assert.isNotNull(card());
    const settings = container.querySelector("[data-org-settings]");
    assert.isTrue(
      Boolean(
        settings.compareDocumentPosition(card()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    );
  });

  it("makes the card editable only with Edit organisation configuration", async () => {
    await open(false);
    assert.equal(card().getAttribute("data-has-edit-privilege"), "false");
    await open(true);
    assert.equal(card().getAttribute("data-has-edit-privilege"), "true");
  });
});
