import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import FormListing from "./FormListing";

/**
 * avniproject/avni-webapp#1872 - the forms list names Consent and Consent withdrawal forms. The Form Type column reads
 * the display name from FormTypeEntities, so this guards that both types stay there.
 */

let mockTableProps;
// FormListing hands the table a ref, so the stand-in takes one too.
jest.mock("adminApp/components/AvniMaterialTable", () =>
  require("react").forwardRef((props, ref) => {
    mockTableProps = { ...props, ref };
    return null;
  }),
);
jest.mock("common/utils/httpClient", () => ({
  httpClient: { get: jest.fn() },
}));
jest.mock("react-router-dom", () => ({ useNavigate: () => jest.fn() }));
jest.mock("react-redux", () => ({
  useSelector: (selector) =>
    selector({ app: { userInfo: { hasAllPrivileges: true, privileges: [] } } }),
}));
jest.mock("./NewFormModal", () => () => null);

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

beforeEach(() => {
  mockTableProps = undefined;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const formTypeCell = (formType) => {
  const column = mockTableProps.columns.find(
    (candidate) => candidate.accessorKey === "formType",
  );
  return column.Cell({ row: { original: { formType } } });
};

describe("FormListing", () => {
  it("shows Consent and Consent withdrawal by name in the forms list", async () => {
    await act(async () => root.render(<FormListing />));

    assert.equal(formTypeCell("Consent"), "Consent");
    assert.equal(formTypeCell("ConsentWithdrawal"), "Consent withdrawal");
  });

  it("still shows a dash for a form type it does not know", async () => {
    await act(async () => root.render(<FormListing />));

    assert.equal(formTypeCell("SomethingElse"), "-");
  });
});
