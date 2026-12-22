import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import { DeleteData } from "./DeleteData";

jest.mock("common/utils/httpClient", () => ({
  httpClient: { delete: jest.fn() },
}));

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

describe("Delete data", () => {
  it("the admin configuration option says the data protection contact is kept", async () => {
    await act(async () =>
      root.render(
        <DeleteData
          openModal
          setOpenModal={jest.fn()}
          orgName="Org"
          hasOrgMetadataDeletionPrivilege
          hasOrgAdminConfigDeletionPrivilege
          setDataDeletedIndicator={jest.fn()}
        />,
      ),
    );
    // The admin configuration option shows only once metadata is ticked. The modal portals into the body.
    await act(async () =>
      document.body.querySelector('input[name="deleteMetadata"]').click(),
    );
    assert.isNotNull(
      document.body.querySelector('input[name="deleteAdminConfig"]'),
    );
    assert.include(
      document.body.textContent,
      "Delete all admin configurations except Administrators and the data protection contact",
    );
  });
});
