import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import DeploymentManager from "./DeploymentManager";

// DeploymentManager only wires screens into react-admin. The Admin shell, the layout and the other
// resources are stand-ins that record what was registered; AdminLayout styles react-admin's Layout the
// moment it is imported, so it cannot be loaded here.
jest.mock("react-admin", () => ({
  Admin: ({ children }) => <div>{children}</div>,
  Resource: ({ name, options }) => (
    <span data-resource={name}>{options && options.label}</span>
  ),
  CustomRoutes: ({ children }) => <div data-custom-routes="">{children}</div>,
}));
jest.mock("react-router-dom", () => ({
  Route: ({ path, element }) => <i data-path={path}>{element}</i>,
}));
jest.mock("react-redux", () => ({
  useSelector: (select) => select({ app: { authSession: {}, userInfo: {} } }),
  useDispatch: () => jest.fn(),
}));
jest.mock("../rootApp/ducks", () => ({
  getAdminOrgs: () => ({ type: "getAdminOrgs" }),
}));
jest.mock("./react-admin-config", () => ({
  authProvider: {},
  dataProvider: {},
  LogoutButton: () => null,
}));
jest.mock("../common/components/utils", () => ({
  WithProps: (props, Component) => Component,
}));
jest.mock("../common/components/AdminLayout", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("../common/components/AdminAppBar", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("./Account", () => ({}));
jest.mock("./AccountOrgAdminUser", () => ({}));
jest.mock("./Organisation", () => ({}));
jest.mock("./OrganisationGroup", () => ({}));
jest.mock("./ConsentNoticeTemplate/ConsentNoticeTemplateList", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("./ConsentNoticeTemplate/ConsentNoticeTemplateEditor", () => ({
  __esModule: true,
  default: () => <b data-editor="" />,
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

beforeEach(async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<DeploymentManager />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("DeploymentManager", () => {
  it("lists Consent Notice Templates in the admin menu", () => {
    const item = container.querySelector(
      '[data-resource="consentNoticeTemplate"]',
    );
    assert.isNotNull(item);
    assert.equal(item.textContent, "Consent Notice Templates");
  });

  it("routes /consentNoticeTemplates/:uuid to the editor", () => {
    const route = container.querySelector(
      '[data-custom-routes] [data-path="/consentNoticeTemplates/:uuid"]',
    );
    assert.isNotNull(route);
    assert.isNotNull(route.querySelector("[data-editor]"));
  });
});
