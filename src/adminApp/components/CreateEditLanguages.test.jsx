import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import CreateEditLanguages from "./CreateEditLanguages";
import { httpClient } from "common/utils/httpClient";

jest.mock("common/utils/httpClient", () => ({
  httpClient: { put: jest.fn() },
}));
const mockLocation = {};
jest.mock("react-router-dom", () => ({
  useLocation: () => mockLocation,
  useNavigate: () => jest.fn(),
}));
jest.mock("react-admin", () => ({ Title: () => null }));
jest.mock("../../common/components/DocumentationContainer", () => ({
  DocumentationContainer: ({ children }) => children,
}));
jest.mock("../../formDesigner/components/CustomizedSnackbar", () => ({
  __esModule: true,
  default: () => null,
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

beforeEach(() => {
  httpClient.put.mockReset();
  httpClient.put.mockResolvedValue({ status: 200, data: {} });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("Saving languages", () => {
  it("sends only languages and the two filter settings, never the data protection contact", async () => {
    mockLocation.state = {
      settings: {
        uuid: "organisation-config-uuid",
        settings: {
          languages: ["en"],
          myDashboardFilters: [],
          searchFilters: [],
          dataProtectionContact: { publicName: "Swasthya Trust" },
        },
      },
    };
    await act(async () => root.render(<CreateEditLanguages />));
    const save = [...container.querySelectorAll("button")].find(
      (b) => b.textContent.trim() === "SAVE",
    );
    await act(async () => save.click());
    expect(httpClient.put).toHaveBeenCalledTimes(1);
    const [url, body] = httpClient.put.mock.calls[0];
    assert.equal(url, "/organisationConfig");
    assert.deepEqual(Object.keys(body.settings), [
      "languages",
      "myDashboardFilters",
      "searchFilters",
    ]);
    assert.deepEqual(body.settings.languages, ["en"]);
  });
});
