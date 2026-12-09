import { act } from "react";
import { createRoot } from "react-dom/client";
import SubjectTypeEdit from "./SubjectTypeEdit";
import { httpClient } from "common/utils/httpClient";

jest.mock("react-admin", () => ({
  Title: () => null,
  useNotify: () => jest.fn(),
}));
jest.mock("react-router-dom", () => ({
  useParams: () => ({ id: "7" }),
  useNavigate: () => jest.fn(),
}));
jest.mock("react-redux", () => ({
  useSelector: (selector) =>
    selector({ app: { organisationConfig: { enableMessaging: false } } }),
}));

let mockSavedSubjectType;
jest.mock("common/utils/httpClient", () => ({
  httpClient: {
    get: jest.fn((url) =>
      Promise.resolve({
        data: url === "/web/subjectType/7" ? mockSavedSubjectType : {},
      }),
    ),
    put: jest.fn(() => Promise.resolve({ status: 200 })),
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
  getMessageRules: jest.fn(),
  getMessageTemplates: jest.fn(),
  saveMessageRules: jest.fn(() => Promise.resolve()),
}));
jest.mock(
  "../../formDesigner/components/MessageRule/MessageRules",
  () => () => null,
);
jest.mock("./EditSubjectTypeFields", () => () => null);
jest.mock("./AdvancedSettings", () => ({
  AdvancedSettings: () => null,
  syncByLocationTurningOnMessage: "",
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

const saveButton = () =>
  [...container.querySelectorAll("button")].find(
    (button) => button.textContent.trim().toLowerCase() === "save",
  );

const openAndSave = async (savedFormats) => {
  mockSavedSubjectType = {
    id: 7,
    uuid: "subject-type-uuid",
    name: "Individual",
    type: "Person",
    shouldSyncByLocation: true,
    groupRoles: [],
    ...savedFormats,
  };
  await act(async () => root.render(<SubjectTypeEdit />));
  await act(async () => saveButton().click());
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  httpClient.put.mockClear();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("Editing a subject type saved with a half-filled name format", () => {
  it("refuses to save until the format is completed or cleared, and says why", async () => {
    await openAndSave({
      validLastNameFormat: { regex: "^[a-z]+$", descriptionKey: null },
    });

    expect(httpClient.put).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Last name");
    expect(container.textContent).toContain("description key");
  });

  it("saves when the format is complete", async () => {
    const format = { regex: "^[a-z]+$", descriptionKey: "lowerCaseOnly" };
    await openAndSave({ validLastNameFormat: format });

    expect(httpClient.put).toHaveBeenCalledWith(
      "/web/subjectType/7",
      expect.objectContaining({ validLastNameFormat: format }),
    );
  });

  it("clears a half-filled last name format on a Group, where the field is hidden, and keeps its roles", async () => {
    const groupRoles = [
      {
        role: "Member",
        subjectMemberName: "Individual",
        minimumNumberOfMembers: 1,
        maximumNumberOfMembers: 10,
      },
    ];
    await openAndSave({
      type: "Group",
      group: true,
      groupRoles,
      validLastNameFormat: { regex: "^[a-z]+$", descriptionKey: null },
    });

    expect(httpClient.put).toHaveBeenCalledWith(
      "/web/subjectType/7",
      expect.objectContaining({ validLastNameFormat: null, groupRoles }),
    );
  });

  it("saves an empty-string regex from a bundle as no format", async () => {
    await openAndSave({
      validFirstNameFormat: { regex: "", descriptionKey: null },
    });

    expect(httpClient.put).toHaveBeenCalledWith(
      "/web/subjectType/7",
      expect.objectContaining({ validFirstNameFormat: null }),
    );
  });
});
