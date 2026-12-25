import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import ConsentNoticeTemplateList from "./ConsentNoticeTemplateList";
import { httpClient } from "common/utils/httpClient";
import { AdminContext } from "react-admin";

const mockNavigate = jest.fn();

jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn(), downloadFile: jest.fn() },
}));
jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useNavigate: () => mockNavigate,
}));
// The drop zone stand-in hands its callback to the test, which passes it real File objects.
let dropProps;
jest.mock("common/components/aiAssistant/UploadDropzone", () => ({
  __esModule: true,
  default: (props) => {
    dropProps = props;
    return null;
  },
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const released = {
  uuid: "set-v1",
  name: "notice.v1",
  status: "released",
  version: 5,
  locales: ["en", "hi_IN", "ka_IN"],
};
const draft = {
  uuid: "set-v2",
  name: "notice.v2",
  status: "draft",
  version: 7,
  locales: ["en"],
};
const importedFile = {
  name: "notice.v4",
  structure: {},
  languages: { en: {} },
};

let container;
let root;
let calls;

const urlsCalled = () =>
  httpClient.fetchJson.mock.calls.map(
    ([url, options]) => `${(options && options.method) || "GET"} ${url}`,
  );

const answer = (routes = {}) =>
  httpClient.fetchJson.mockImplementation(async (url, options = {}) => {
    const key = `${options.method || "GET"} ${url}`;
    if (routes[key] instanceof Error || (routes[key] && routes[key].reject))
      throw routes[key].reject || routes[key];
    if (key in routes) return { json: routes[key] };
    if (key === "GET /web/consentTemplateSet")
      return { json: [released, draft] };
    return { json: {} };
  });

const open = async () =>
  act(async () =>
    root.render(
      <AdminContext>
        <ConsentNoticeTemplateList />
      </AdminContext>,
    ),
  );
const text = () => document.body.textContent;
const button = (label) =>
  [...document.body.querySelectorAll("button")].find(
    (b) => b.textContent.trim() === label,
  );
const rowOf = (name) =>
  [...document.body.querySelectorAll("tbody tr")].find((r) =>
    r.textContent.includes(name),
  );
const click = async (element) => act(async () => element.click());
const type = async (input, value) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const openImport = async () => {
  if (!dropProps || !button("Import as draft")) await click(button("Import"));
};
const chooseText = async (content, name = "x.json") => {
  await openImport();
  await act(async () => dropProps.onFiles([new File([content], name)]));
};
const select = async (fileObject, name) =>
  chooseText(JSON.stringify(fileObject), name);
const importButton = () => button("Import as draft");
const upload = async () => click(importButton());

beforeEach(() => {
  httpClient.fetchJson.mockReset();
  httpClient.downloadFile.mockReset();
  mockNavigate.mockReset();
  dropProps = undefined;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("ConsentNoticeTemplateList", () => {
  it("lists each set's name, status and languages", async () => {
    answer();
    await open();
    assert.include(rowOf("notice.v1").textContent, "Released");
    assert.include(rowOf("notice.v1").textContent, "English, Hindi, Kannada");
    assert.include(rowOf("notice.v2").textContent, "Draft");
  });

  it("opens a set in the editor when its row is clicked", async () => {
    answer();
    await open();
    await click(rowOf("notice.v1").querySelector("td"));
    assert.deepEqual(mockNavigate.mock.calls[0], [
      "/admin/consentNoticeTemplates/set-v1",
    ]);
  });

  it("does not open the set when a button in its row is clicked", async () => {
    answer();
    await open();
    await click(
      [...rowOf("notice.v1").querySelectorAll("button")].find(
        (b) => b.textContent === "New draft",
      ),
    );
    assert.equal(mockNavigate.mock.calls.length, 0);
    assert.include(text(), "New draft from notice.v1");
  });

  it("shows the chosen file's name and what it holds", async () => {
    answer();
    await open();
    await select(
      {
        name: "notice.v4",
        structure: {},
        languages: { en: { "a.X": "A", "b.Y": "B" }, hi_IN: { "a.X": "" } },
      },
      "notice.v4.json",
    );
    const chosen = document.body.querySelector('[data-testid="chosen-file"]');
    assert.include(chosen.textContent, "notice.v4.json");
    assert.include(
      chosen.textContent,
      "Set notice.v4 · 2 languages (English, Hindi) · 2 items",
    );
    await chooseText("not json", "broken.json");
    assert.include(text(), "broken.json");
    assert.include(text(), "This file is not a consent template set.");
    assert.isTrue(importButton().disabled);
  });

  it("closes the import dialog on Cancel without sending anything", async () => {
    answer();
    await open();
    await select(importedFile);
    await click(button("Cancel"));
    // The dialog leaves after its closing transition.
    await act(async () => new Promise((resolve) => setTimeout(resolve, 500)));
    assert.isUndefined(importButton());
    assert.notInclude(urlsCalled().join(), "import");
  });

  it("starts a new draft from any set, released or draft, and opens it", async () => {
    answer({
      "POST /web/consentTemplateSet/set-v1/draft": { uuid: "new-uuid" },
    });
    await open();
    await click(
      [...rowOf("notice.v1").querySelectorAll("button")].find(
        (b) => b.textContent === "New draft",
      ),
    );
    await type(document.body.querySelector("input[type=text]"), "notice.v3");
    await click(button("Create draft"));
    const draftCall = httpClient.fetchJson.mock.calls.find(([url]) =>
      url.endsWith("/set-v1/draft"),
    );
    assert.equal(draftCall[1].body, JSON.stringify({ name: "notice.v3" }));
    assert.deepEqual(mockNavigate.mock.calls[0], [
      "/admin/consentNoticeTemplates/new-uuid",
    ]);
  });

  it("shows the server's refusal of a duplicate draft name", async () => {
    answer({
      "POST /web/consentTemplateSet/set-v1/draft": {
        reject: {
          status: 400,
          message: "A template set named notice.v3 already exists",
        },
      },
    });
    await open();
    await click(
      [...rowOf("notice.v1").querySelectorAll("button")].find(
        (b) => b.textContent === "New draft",
      ),
    );
    await type(document.body.querySelector("input[type=text]"), "notice.v3");
    await click(button("Create draft"));
    assert.include(text(), "A template set named notice.v3 already exists");
    assert.equal(mockNavigate.mock.calls.length, 0);
  });

  it("shows a sentence when the refusal has no reason", async () => {
    answer({
      "POST /web/consentTemplateSet/set-v1/draft": {
        reject: { status: 400, message: "" },
      },
    });
    await open();
    await click(
      [...rowOf("notice.v1").querySelectorAll("button")].find(
        (b) => b.textContent === "New draft",
      ),
    );
    await type(document.body.querySelector("input[type=text]"), "x");
    await click(button("Create draft"));
    assert.include(
      text(),
      "The server refused this without a reason. Check the set's wording, then try again.",
    );
  });

  it("exports a set as one file", async () => {
    answer();
    httpClient.downloadFile.mockResolvedValue();
    await open();
    await click(
      [...rowOf("notice.v1").querySelectorAll("button")].find(
        (b) => b.textContent === "Export",
      ),
    );
    assert.equal(httpClient.downloadFile.mock.calls.length, 1);
    assert.deepEqual(httpClient.downloadFile.mock.calls[0], [
      "/web/consentTemplateSet/set-v1/export",
      "notice.v1.json",
    ]);
  });

  it("shows when an export fails", async () => {
    answer();
    httpClient.downloadFile.mockRejectedValue({ response: { status: 403 } });
    await open();
    await click(
      [...rowOf("notice.v1").querySelectorAll("button")].find(
        (b) => b.textContent === "Export",
      ),
    );
    assert.include(text(), "Could not download notice.v1: 403");
  });

  it("lets the file be chosen and uploaded", async () => {
    answer();
    await open();
    await openImport();
    assert.isTrue(importButton().disabled);
    await select(importedFile);
    assert.isFalse(importButton().disabled);
  });

  it("imports a file as a draft and opens it", async () => {
    answer({
      "POST /web/consentTemplateSet/import": { uuid: "imported-uuid" },
    });
    await open();
    await select(importedFile);
    await upload();
    assert.include(urlsCalled(), "POST /web/consentTemplateSet/import");
    const call = httpClient.fetchJson.mock.calls.find(([url]) =>
      url.includes("/import"),
    );
    assert.equal(call[1].body, JSON.stringify(importedFile));
    assert.deepEqual(mockNavigate.mock.calls[0], [
      "/admin/consentNoticeTemplates/imported-uuid",
    ]);
  });

  it("refuses a file that is not JSON before sending it", async () => {
    answer();
    await open();
    await chooseText("not json");
    assert.include(text(), "This file is not a consent template set.");
    assert.isTrue(importButton().disabled);
    assert.notInclude(urlsCalled().join(), "import");
  });

  it("refuses a JSON file that has no name", async () => {
    answer();
    await open();
    for (const content of [
      { structure: {}, languages: {} },
      { name: "  " },
      [1],
    ]) {
      await select(content);
      assert.include(text(), "This file is not a consent template set.");
      assert.isTrue(importButton().disabled);
    }
    assert.notInclude(urlsCalled().join(), "import");
  });

  it("asks before an import replaces a draft of the same name, and sends that draft's version", async () => {
    answer({
      "POST /web/consentTemplateSet/import?version=7": { uuid: "set-v2" },
    });
    await open();
    await select({ ...importedFile, name: " notice.v2 " });
    await upload();
    assert.include(
      text(),
      "A draft named notice.v2 already exists. Replace it with this file? Its structure and wording are replaced, and languages not in the file are removed.",
    );
    assert.notInclude(urlsCalled().join(), "import");
    await click(button("Replace"));
    assert.include(
      urlsCalled(),
      "POST /web/consentTemplateSet/import?version=7",
    );
    assert.deepEqual(mockNavigate.mock.calls[0], [
      "/admin/consentNoticeTemplates/set-v2",
    ]);
  });

  it("sends nothing when the replace question is answered No", async () => {
    answer();
    await open();
    await select({ ...importedFile, name: "notice.v2" });
    await upload();
    await click(button("Cancel"));
    assert.notInclude(urlsCalled().join(), "import");
    assert.equal(mockNavigate.mock.calls.length, 0);
  });

  it("says an import over a released set is refused, by the server's own message", async () => {
    answer({
      "POST /web/consentTemplateSet/import": {
        reject: {
          status: 400,
          message:
            "Consent template set notice.v1 is already released on this server and can't be replaced",
        },
      },
    });
    await open();
    await select({ ...importedFile, name: "notice.v1" });
    await upload();
    assert.include(
      text(),
      "already released on this server and can't be replaced",
    );
    assert.equal(mockNavigate.mock.calls.length, 0);
  });

  it("reloads the list when an import is refused, so a retry sends the current version", async () => {
    answer({
      "POST /web/consentTemplateSet/import?version=7": {
        reject: {
          status: 400,
          message: "notice.v2 was changed by someone else since you opened it",
        },
      },
    });
    await open();
    await select({ ...importedFile, name: "notice.v2" });
    await upload();
    await click(button("Replace"));
    const lists = urlsCalled().filter(
      (u) => u === "GET /web/consentTemplateSet",
    );
    assert.equal(lists.length, 2);
  });

  it("keeps the new draft dialog open with the typed name when the server refuses", async () => {
    answer({
      "POST /web/consentTemplateSet/set-v1/draft": {
        reject: {
          status: 400,
          message: "A template set named notice.v3 already exists",
        },
      },
    });
    await open();
    await click(
      [...rowOf("notice.v1").querySelectorAll("button")].find(
        (b) => b.textContent === "New draft",
      ),
    );
    await type(document.body.querySelector("input[type=text]"), "notice.v3");
    await click(button("Create draft"));
    assert.equal(
      document.body.querySelector("input[type=text]").value,
      "notice.v3",
    );
    assert.include(text(), "A template set named notice.v3 already exists");
  });

  it("sends Create draft once on a double click", async () => {
    let finish;
    httpClient.fetchJson.mockImplementation(async (url, options = {}) => {
      if (options.method === "POST")
        return new Promise((resolve) => {
          finish = () => resolve({ json: { uuid: "u" } });
        });
      return { json: [released, draft] };
    });
    await open();
    await click(
      [...rowOf("notice.v1").querySelectorAll("button")].find(
        (b) => b.textContent === "New draft",
      ),
    );
    await type(document.body.querySelector("input[type=text]"), "n");
    const create = button("Create draft");
    await act(async () => create.click());
    await act(async () => create.click());
    assert.equal(urlsCalled().filter((u) => u.startsWith("POST")).length, 1);
    await act(async () => finish());
  });

  it("sends an import once on a double click", async () => {
    let finish;
    httpClient.fetchJson.mockImplementation(async (url, options = {}) => {
      if (options.method === "POST")
        return new Promise((resolve) => {
          finish = () => resolve({ json: { uuid: "u" } });
        });
      return { json: [released, draft] };
    });
    await open();
    await select(importedFile);
    await upload();
    assert.isTrue(importButton().disabled);
    await upload();
    assert.equal(urlsCalled().filter((u) => u.startsWith("POST")).length, 1);
    await act(async () => finish());
  });
});
