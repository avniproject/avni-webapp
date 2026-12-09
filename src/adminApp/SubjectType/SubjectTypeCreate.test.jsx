import { act } from "react";
import { createRoot } from "react-dom/client";
import SubjectTypeCreate from "./SubjectTypeCreate";
import { httpClient } from "common/utils/httpClient";

// The real DocumentationContainer imports react-markdown, an ES module Jest here cannot load.
jest.mock("../../common/components/DocumentationContainer", () => ({
  DocumentationContainer: ({ children }) => <div>{children}</div>,
}));
jest.mock("react-admin", () => ({
  Title: () => null,
  useNotify: () => jest.fn(),
}));
jest.mock("react-router-dom", () => ({ useNavigate: () => jest.fn() }));
jest.mock("react-redux", () => ({
  useSelector: (selector) =>
    selector({ app: { organisationConfig: { enableMessaging: false } } }),
}));
jest.mock("common/utils/httpClient", () => ({
  httpClient: {
    post: jest.fn(() =>
      Promise.resolve({ status: 200, data: { id: 3, subjectTypeId: 3 } }),
    ),
  },
}));
jest.mock("./effects", () => ({
  useFormMappings: () => {},
  useLocationType: () => {},
}));
jest.mock("../../common/utils/S3Client", () => ({
  MediaFolder: { ICONS: "icons" },
  uploadImage: jest.fn(() => Promise.resolve([null, null])),
}));
jest.mock("../service/MessageService", () => ({
  getMessageTemplates: jest.fn(),
  saveMessageRules: jest.fn(() => Promise.resolve()),
}));
jest.mock(
  "../../formDesigner/components/MessageRule/MessageRules",
  () => () => null,
);

// The screen's state lives in a reducer it hands to its child panels; these stand-ins keep that dispatch.
let mockDispatch;
jest.mock("./EditSubjectTypeFields", () => ({ dispatch }) => {
  mockDispatch = dispatch;
  return null;
});
jest.mock("./AdvancedSettings", () => ({ AdvancedSettings: () => null }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

const saveButton = () =>
  [...container.querySelectorAll("button")].find(
    (button) => button.textContent.trim().toLowerCase() === "save",
  );

const fillInAndSave = async (actions) => {
  await act(async () => root.render(<SubjectTypeCreate />));
  await act(async () => {
    mockDispatch({ type: "name", payload: "Individual" });
    mockDispatch({ type: "type", payload: "Person" });
    actions.forEach((action) => mockDispatch(action));
  });
  await act(async () => saveButton().click());
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  httpClient.post.mockClear();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("Creating a subject type with a name format", () => {
  it("refuses to save a regex without a description key, and says why", async () => {
    await fillInAndSave([{ type: "validFirstNameRegex", payload: "^[a-z]+$" }]);

    expect(httpClient.post).not.toHaveBeenCalled();
    expect(container.textContent).toContain("First name");
    expect(container.textContent).toContain("description key");
  });

  it("refuses to save a description key without a regex", async () => {
    await fillInAndSave([
      { type: "validFirstNameDescriptionKey", payload: "lowerCaseOnly" },
    ]);

    expect(httpClient.post).not.toHaveBeenCalled();
    expect(container.textContent).toContain("First name");
  });

  it("saves when both the regex and the description key are filled", async () => {
    await fillInAndSave([
      { type: "validFirstNameRegex", payload: "^[a-z]+$" },
      { type: "validFirstNameDescriptionKey", payload: "lowerCaseOnly" },
    ]);

    expect(httpClient.post).toHaveBeenCalledWith(
      "/web/subjectType",
      expect.objectContaining({
        validFirstNameFormat: {
          regex: "^[a-z]+$",
          descriptionKey: "lowerCaseOnly",
        },
      }),
    );
  });

  it("saves a whitespace-only regex with no description key as no format", async () => {
    await fillInAndSave([{ type: "validFirstNameRegex", payload: "   " }]);

    expect(httpClient.post).toHaveBeenCalledWith(
      "/web/subjectType",
      expect.objectContaining({ validFirstNameFormat: null }),
    );
  });
});
