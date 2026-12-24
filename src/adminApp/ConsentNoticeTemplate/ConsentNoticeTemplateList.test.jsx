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
// The real FileUpload reads the file with a FileReader; this stand-in hands its callbacks to the test.
let uploadProps;
jest.mock("common/components/FileUpload", () => ({
  __esModule: true,
  default: (props) => {
    uploadProps = props;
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
const select = async (fileObject) => {
  await act(async () =>
    uploadProps.onSelect(JSON.stringify(fileObject), { name: "x.json" }),
  );
};
const upload = async () => act(async () => uploadProps.onUpload());

beforeEach(() => {
  httpClient.fetchJson.mockReset();
  httpClient.downloadFile.mockReset();
  mockNavigate.mockReset();
  uploadProps = undefined;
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

  it("shows the name of the chosen file", async () => {
    answer();
    await open();
    assert.isUndefined(uploadProps.fileName);
    await act(async () =>
      uploadProps.onSelect(JSON.stringify(importedFile), {
        name: "notice.v4.json",
      }),
    );
    assert.equal(uploadProps.fileName, "notice.v4.json");
    await act(async () =>
      uploadProps.onSelect("not json", { name: "broken.json" }),
    );
    assert.isUndefined(uploadProps.fileName);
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
    assert.isTrue(uploadProps.canSelect);
    assert.isFalse(uploadProps.canUpload);
    await select(importedFile);
    assert.isTrue(uploadProps.canUpload);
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
    const error = uploadProps.onSelect("not json", { name: "x.json" });
    assert.equal(error, "This file is not a consent template set.");
    assert.isFalse(uploadProps.canUpload);
    assert.notInclude(urlsCalled().join(), "import");
  });

  it("refuses a JSON file that has no name", async () => {
    answer();
    await open();
    assert.equal(
      uploadProps.onSelect(
        JSON.stringify({ structure: {}, languages: {} }),
        {},
      ),
      "This file is not a consent template set.",
    );
    assert.equal(
      uploadProps.onSelect(JSON.stringify({ name: "  " }), {}),
      "This file is not a consent template set.",
    );
    assert.equal(
      uploadProps.onSelect(JSON.stringify([1]), {}),
      "This file is not a consent template set.",
    );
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
    assert.isFalse(uploadProps.canUpload);
    await upload();
    assert.equal(urlsCalled().filter((u) => u.startsWith("POST")).length, 1);
    await act(async () => finish());
  });
});
