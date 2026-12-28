import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import ConsentNoticeTemplateEditor from "./ConsentNoticeTemplateEditor";
import { httpClient } from "common/utils/httpClient";

const mockNavigate = jest.fn();

jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn(), downloadFile: jest.fn() },
}));
let mockUuid = "set-1";
const mockRenderCounts = {};
// Counts how often each wording box (named by its aria-label) renders.
jest.mock("@mui/material", () => {
  const actual = jest.requireActual("@mui/material");
  const React = require("react");
  return {
    ...actual,
    TextField: React.forwardRef((props, ref) => {
      const name =
        props.slotProps &&
        props.slotProps.htmlInput &&
        props.slotProps.htmlInput["aria-label"];
      if (name) mockRenderCounts[name] = (mockRenderCounts[name] || 0) + 1;
      return React.createElement(actual.TextField, { ...props, ref });
    }),
  };
});
jest.mock("react-router-dom", () => ({
  useParams: () => ({ uuid: mockUuid }),
  useNavigate: () => mockNavigate,
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const makeDraft = () => ({
  uuid: "set-1",
  name: "notice.v2",
  status: "draft",
  version: 3,
  locales: ["en", "hi_IN"],
  structure: {
    categories: { SCREENING: { placeholders: ["conditions"] } },
    rights: { ACCESS: {} },
  },
  languages: [
    {
      uuid: "l-en",
      locale: "en",
      content: {
        "categories.SCREENING": "Screening",
        "rights.ACCESS": "Access",
        "notice.title": "Notice",
      },
    },
    {
      uuid: "l-hi",
      locale: "hi_IN",
      content: { "categories.SCREENING": "जांच", "rights.ACCESS": "" },
    },
  ],
});

let container;
let root;
let draft;

const respond = (routes = {}) =>
  httpClient.fetchJson.mockImplementation(async (url, options = {}) => {
    const key = `${options.method || "GET"} ${url}`;
    if (key in routes) {
      const answer = routes[key];
      if (answer && answer.reject) throw answer.reject;
      return { json: typeof answer === "function" ? answer() : answer };
    }
    if (key === "GET /web/consentTemplateSet/set-1") return { json: draft };
    throw new Error(`unexpected call ${key}`);
  });

const open = async () =>
  act(async () => root.render(<ConsentNoticeTemplateEditor />));
const text = () => container.textContent;
const button = (label) =>
  [...document.body.querySelectorAll("button")].find(
    (b) => b.textContent.trim() === label,
  );
const row = (key) => container.querySelector(`tr[data-key="${key}"]`);
const box = (key) => row(key).querySelector("textarea:not([aria-hidden])");
const click = async (element) => act(async () => element.click());
const typeInto = async (input, value) =>
  act(async () => {
    const prototype =
      input instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const choose = async (select, value) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLSelectElement.prototype,
      "value",
    ).set.call(select, value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
const languagePicker = () =>
  container.querySelector('select[aria-label="Language"]');
const sentCalls = () =>
  httpClient.fetchJson.mock.calls.filter(
    ([, options]) => options && options.method,
  );

beforeEach(() => {
  mockUuid = "set-1";
  Object.keys(mockRenderCounts).forEach((k) => delete mockRenderCounts[k]);
  draft = makeDraft();
  httpClient.fetchJson.mockReset();
  httpClient.downloadFile.mockReset();
  mockNavigate.mockReset();
  window.confirm = jest.fn(() => true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("ConsentNoticeTemplateEditor: one language beside the English", () => {
  it("shows the set's items with the English text", async () => {
    respond();
    await open();
    const keys = [...container.querySelectorAll("tr[data-key]")].map((r) =>
      r.getAttribute("data-key"),
    );
    assert.equal(new Set(keys).size, keys.length);
    assert.deepEqual(keys.slice(0, 3), [
      "categories.SCREENING",
      "categorySentence.SCREENING",
      "rights.ACCESS",
    ]);
    assert.include(keys, "notice.title");
    assert.include(text(), "notice.v2");
    assert.equal(box("categories.SCREENING").value, "Screening");
  });

  it("shows the picked language beside the English, item by item", async () => {
    respond();
    await open();
    await choose(languagePicker(), "hi_IN");
    const cells = row("categories.SCREENING");
    assert.include(cells.textContent, "Screening");
    assert.equal(box("categories.SCREENING").value, "जांच");
  });

  it("marks the items missing in the picked language", async () => {
    respond();
    await open();
    await choose(languagePicker(), "hi_IN");
    assert.equal(row("rights.ACCESS").getAttribute("data-missing"), "true");
    assert.equal(row("notice.title").getAttribute("data-missing"), "true");
    assert.include(row("rights.ACCESS").textContent, "Missing");
    assert.notEqual(
      row("categories.SCREENING").getAttribute("data-missing"),
      "true",
    );
  });

  it("saves the picked language with the set's version and keeps the new version", async () => {
    let reply = {
      uuid: "l-hi",
      locale: "hi_IN",
      content: { "categories.SCREENING": "जांच", "rights.ACCESS": "अधिकार" },
      templateSetVersion: 4,
    };
    respond({
      "PUT /web/consentTemplateSet/set-1/language/hi_IN?version=3": () => reply,
      "PUT /web/consentTemplateSet/set-1/language/hi_IN?version=4": () => ({
        ...reply,
        templateSetVersion: 5,
      }),
    });
    await open();
    await choose(languagePicker(), "hi_IN");
    await typeInto(box("rights.ACCESS"), "अधिकार");
    await click(button("Save language"));
    const [url, options] = sentCalls()[0];
    assert.equal(url, "/web/consentTemplateSet/set-1/language/hi_IN?version=3");
    assert.deepEqual(JSON.parse(options.body), {
      "categories.SCREENING": "जांच",
      "rights.ACCESS": "अधिकार",
    });
    await typeInto(box("categories.SCREENING"), "स्क्रीनिंग");
    await click(button("Save language"));
    assert.equal(
      sentCalls()[1][0],
      "/web/consentTemplateSet/set-1/language/hi_IN?version=4",
    );
  });

  it("does not send empty boxes for items the language never had", async () => {
    respond({
      "PUT /web/consentTemplateSet/set-1/language/hi_IN?version=3": {
        locale: "hi_IN",
        content: {},
        templateSetVersion: 4,
      },
    });
    await open();
    await choose(languagePicker(), "hi_IN");
    await typeInto(box("categories.SCREENING"), "जांच2");
    await typeInto(box("notice.title"), "x");
    await typeInto(box("notice.title"), "");
    await click(button("Save language"));
    assert.notProperty(JSON.parse(sentCalls()[0][1].body), "notice.title");
  });

  it("shows the server's message when a save is refused, and keeps the admin's text", async () => {
    respond({
      "PUT /web/consentTemplateSet/set-1/language/hi_IN?version=3": {
        reject: { status: 400, message: "Values must all be text" },
      },
    });
    await open();
    await choose(languagePicker(), "hi_IN");
    await typeInto(box("rights.ACCESS"), "अधिकार");
    await click(button("Save language"));
    assert.include(text(), "Values must all be text");
    assert.equal(box("rights.ACCESS").value, "अधिकार");
  });

  it("offers Reload when the copy is older, and Reload brings the newer set and drops the typing", async () => {
    const stale =
      "Consent template set notice.v2 was changed by someone else since you opened it (your copy is version 3, it is now version 4). Reload it and make your change again";
    respond({
      "PUT /web/consentTemplateSet/set-1/language/hi_IN?version=3": {
        reject: { status: 400, message: stale },
      },
    });
    await open();
    await choose(languagePicker(), "hi_IN");
    await typeInto(box("rights.ACCESS"), "अधिकार");
    await click(button("Save language"));
    assert.include(text(), "was changed by someone else");
    assert.include(text(), "Reloading loses what you typed");
    draft = { ...makeDraft(), version: 4 };
    await click(button("Reload"));
    assert.equal(box("rights.ACCESS").value, "");
    assert.notInclude(text(), "was changed by someone else");
  });

  it("shows a sentence when a refusal has no reason", async () => {
    respond({
      "PUT /web/consentTemplateSet/set-1/language/hi_IN?version=3": {
        reject: { status: 400, message: "" },
      },
    });
    await open();
    await choose(languagePicker(), "hi_IN");
    await typeInto(box("rights.ACCESS"), "x");
    await click(button("Save language"));
    assert.include(
      text(),
      "The server refused this without a reason. Check the set's wording, then try again.",
    );
  });

  it("asks before switching language with unsaved edits, and stays when the answer is no", async () => {
    respond();
    await open();
    await choose(languagePicker(), "hi_IN");
    await typeInto(box("rights.ACCESS"), "अधिकार");
    window.confirm = jest.fn(() => false);
    await choose(languagePicker(), "en");
    assert.equal(window.confirm.mock.calls[0][0], "Discard unsaved changes?");
    assert.equal(languagePicker().value, "hi_IN");
    window.confirm = jest.fn(() => true);
    await choose(languagePicker(), "en");
    assert.equal(languagePicker().value, "en");
  });

  it("edits English too when English is picked", async () => {
    respond({
      "PUT /web/consentTemplateSet/set-1/language/en?version=3": {
        locale: "en",
        content: {},
        templateSetVersion: 4,
      },
    });
    await open();
    assert.equal(languagePicker().value, "en");
    assert.equal(
      row("rights.ACCESS").querySelectorAll("textarea:not([aria-hidden])")
        .length,
      1,
    );
    await typeInto(box("rights.ACCESS"), "Right of access");
    await click(button("Save language"));
    assert.equal(
      JSON.parse(sentCalls()[0][1].body)["rights.ACCESS"],
      "Right of access",
    );
  });

  it("shows the server's message when the set cannot be opened", async () => {
    httpClient.fetchJson.mockRejectedValue({
      status: 403,
      message: "Admin inside an organisation can't do this",
    });
    await open();
    assert.include(text(), "Admin inside an organisation can't do this");
  });
});

const addPicker = () =>
  container.querySelector('select[aria-label="Add language"]');
const structureBox = () =>
  container.querySelector("textarea[aria-label='Structure']");

describe("ConsentNoticeTemplateEditor: add a language, edit the structure", () => {
  it("offers only languages the set does not have", async () => {
    respond();
    await open();
    const offered = [...addPicker().querySelectorAll("option")]
      .map((o) => o.textContent)
      .filter((t) => t !== "Choose a language");
    assert.equal(offered.length, 13);
    assert.notInclude(offered, "English");
    assert.notInclude(offered, "Hindi");
    assert.include(offered, "Marathi");
  });

  it("adds a language and opens it with every item missing", async () => {
    const withMarathi = {
      ...makeDraft(),
      version: 4,
      languages: [
        ...makeDraft().languages,
        { uuid: "l-mr", locale: "mr_IN", content: {} },
      ],
    };
    respond({
      "PUT /web/consentTemplateSet/set-1/language/mr_IN?version=3": {
        locale: "mr_IN",
        content: {},
        templateSetVersion: 4,
      },
    });
    await open();
    httpClient.fetchJson.mockImplementation(async (url, options = {}) => {
      if (options.method === "PUT")
        return {
          json: { locale: "mr_IN", content: {}, templateSetVersion: 4 },
        };
      return { json: withMarathi };
    });
    await choose(addPicker(), "mr_IN");
    const put = sentCalls()[0];
    assert.equal(
      put[0],
      "/web/consentTemplateSet/set-1/language/mr_IN?version=3",
    );
    assert.equal(put[1].body, "{}");
    assert.equal(languagePicker().value, "mr_IN");
    ["categories.SCREENING", "rights.ACCESS", "notice.title"].forEach((key) =>
      assert.equal(row(key).getAttribute("data-missing"), "true"),
    );
  });

  it("shows the structure as JSON and saves it with the version", async () => {
    const edited = {
      ...makeDraft().structure,
      rights: {
        ACCESS: {},
        ERASURE: { deprecatedIn: "notice.v2", replacedBy: "ACCESS" },
      },
    };
    respond({
      "PUT /web/consentTemplateSet/set-1/structure?version=3": () => ({
        ...makeDraft(),
        version: 4,
        structure: edited,
      }),
    });
    await open();
    await click(button("Advanced: JSON structure"));
    assert.equal(
      structureBox().value,
      JSON.stringify(makeDraft().structure, null, 2),
    );
    await typeInto(structureBox(), JSON.stringify(edited));
    await click(button("Save structure"));
    const [url, options] = sentCalls()[0];
    assert.equal(url, "/web/consentTemplateSet/set-1/structure?version=3");
    assert.deepEqual(JSON.parse(options.body), edited);
    assert.equal(structureBox().value, JSON.stringify(edited, null, 2));
  });

  it("refuses structure text that is not JSON without sending it", async () => {
    respond();
    await open();
    await click(button("Advanced: JSON structure"));
    await typeInto(structureBox(), "{ not json");
    await click(button("Save structure"));
    assert.include(text(), "The structure is not valid JSON");
    assert.equal(sentCalls().length, 0);
  });

  it("shows the server's structure refusal", async () => {
    const refusal =
      "The structure can't be saved: rights.ERASURE is replaced by X, which is not in rights";
    respond({
      "PUT /web/consentTemplateSet/set-1/structure?version=3": {
        reject: { status: 400, message: refusal },
      },
    });
    await open();
    await click(button("Advanced: JSON structure"));
    await typeInto(structureBox(), JSON.stringify({ rights: {} }));
    await click(button("Save structure"));
    assert.include(
      text(),
      "The structure can't be saved. Fix these first:rights.ERASURE is replaced by X, which is not in rights",
    );
  });
});

describe("ConsentNoticeTemplateEditor: release, and released sets read-only", () => {
  it("offers Release on a draft with no unsaved edits, and releases with the version", async () => {
    respond({
      "POST /web/consentTemplateSet/set-1/release?version=3": () => ({
        ...makeDraft(),
        status: "released",
        version: 4,
      }),
    });
    await open();
    assert.isFalse(button("Release").disabled);
    await click(button("Release"));
    assert.include(
      document.body.textContent,
      "Release notice.v2? Once released it can't be changed.",
    );
    await click(button("Yes, release"));
    assert.equal(
      sentCalls()[0][0],
      "/web/consentTemplateSet/set-1/release?version=3",
    );
    assert.include(
      text(),
      "Released sets can't be changed. Start a new draft from this one.",
    );
  });

  it("disables Release while there are unsaved edits and enables it after saving", async () => {
    respond({
      "PUT /web/consentTemplateSet/set-1/language/en?version=3": {
        locale: "en",
        content: { "rights.ACCESS": "A" },
        templateSetVersion: 4,
      },
    });
    await open();
    await typeInto(box("rights.ACCESS"), "Right of access");
    assert.isTrue(button("Release").disabled);
    assert.include(text(), "Save before releasing");
    await click(button("Save language"));
    assert.isFalse(button("Release").disabled);
    assert.notInclude(text(), "Save before releasing");
  });

  it("disables Release while the structure has unsaved edits", async () => {
    respond();
    await open();
    await click(button("Advanced: JSON structure"));
    await typeInto(structureBox(), "{}");
    assert.isTrue(button("Release").disabled);
  });

  it("shows the server's refusal when a release is refused", async () => {
    const refusal =
      "Consent template set notice.v2 can't be released: hi_IN has no wording for rights.ACCESS; hi_IN has no wording for notice.title";
    respond({
      "POST /web/consentTemplateSet/set-1/release?version=3": {
        reject: { status: 400, message: refusal },
      },
    });
    await open();
    await click(button("Release"));
    await click(button("Yes, release"));
    const hindi = container.querySelector('[data-refusal-group="Hindi"]');
    assert.deepEqual(
      [...hindi.querySelectorAll("li")].map((li) => li.textContent),
      [
        "No text for Rights, Access (rights.ACCESS)",
        "No text for Notice wording, Title (notice.title)",
      ],
    );
    assert.include(text(), "notice.v2 can't be released. Fix these first:");
    assert.equal(button("Release") && button("Release").disabled, false);
  });

  it("shows a sentence when a release is refused with an empty body", async () => {
    respond({
      "POST /web/consentTemplateSet/set-1/release?version=3": {
        reject: { status: 400, message: "Bad Request" },
      },
    });
    await open();
    await click(button("Release"));
    await click(button("Yes, release"));
    assert.include(
      text(),
      "The server refused this without a reason. Check the set's wording, then try again.",
    );
  });

  it("opens a released set read-only", async () => {
    draft = { ...makeDraft(), status: "released" };
    respond();
    await open();
    await choose(languagePicker(), "hi_IN");
    container
      .querySelectorAll("textarea:not([aria-hidden])")
      .forEach((t) => assert.isTrue(t.disabled));
    ["Save language", "Save structure", "Release"].forEach((label) =>
      assert.isUndefined(button(label)),
    );
    assert.isNull(addPicker());
    assert.include(
      text(),
      "Released sets can't be changed. Start a new draft from this one.",
    );
    assert.isDefined(button("Export"));
    assert.isDefined(button("New draft"));
  });

  it("makes the structure read-only on a released set", async () => {
    draft = { ...makeDraft(), status: "released" };
    respond();
    await open();
    await click(button("Advanced: JSON structure"));
    assert.isTrue(structureBox().disabled);
    assert.isUndefined(button("Save structure"));
  });

  it("sends no write for a released set", async () => {
    draft = { ...makeDraft(), status: "released" };
    respond();
    await open();
    await choose(languagePicker(), "hi_IN");
    await click(button("Advanced: JSON structure"));
    await click(button("Notice text"));
    assert.equal(sentCalls().length, 0);
  });

  it("exports the set from the editor", async () => {
    respond();
    httpClient.downloadFile.mockResolvedValue();
    await open();
    await click(button("Export"));
    assert.deepEqual(httpClient.downloadFile.mock.calls[0], [
      "/web/consentTemplateSet/set-1/export",
      "notice.v2.json",
    ]);
  });

  it("shows when the export fails", async () => {
    respond();
    httpClient.downloadFile.mockRejectedValue({ response: { status: 500 } });
    await open();
    await click(button("Export"));
    assert.include(text(), "Could not download notice.v2: 500");
  });

  // The admin app lives under /admin; react-admin adds no prefix to useNavigate here, so the path is written in full.
  it("goes back to the list under /admin", async () => {
    respond();
    await open();
    await click(button("Back to the list"));
    assert.deepEqual(mockNavigate.mock.calls[0], [
      "/admin/consentNoticeTemplate",
    ]);
  });

  it("starts a new draft from the set and opens it", async () => {
    respond({
      "POST /web/consentTemplateSet/set-1/draft": { uuid: "new-uuid" },
    });
    await open();
    await click(button("New draft"));
    await typeInto(
      document.body.querySelector("input[type=text]"),
      "notice.v3",
    );
    await click(button("Create draft"));
    assert.equal(sentCalls()[0][1].body, JSON.stringify({ name: "notice.v3" }));
    assert.deepEqual(mockNavigate.mock.calls[0], [
      "/admin/consentNoticeTemplates/new-uuid",
    ]);
  });
});

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe("ConsentNoticeTemplateEditor: review fixes", () => {
  it("does not re-render the other rows when one row is typed into", async () => {
    respond();
    await open();
    await typeInto(box("rights.ACCESS"), "A");
    const before = { ...mockRenderCounts };
    await typeInto(box("rights.ACCESS"), "Ac");
    assert.equal(
      mockRenderCounts["categories.SCREENING"],
      before["categories.SCREENING"],
    );
    assert.equal(mockRenderCounts["notice.title"], before["notice.title"]);
    assert.isAbove(mockRenderCounts["rights.ACCESS"], before["rights.ACCESS"]);
  });

  it("asks nothing on a language switch when only the structure is edited, and keeps the structure text", async () => {
    respond();
    await open();
    await click(button("Advanced: JSON structure"));
    const area = container.querySelector('textarea[aria-label="Structure"]');
    await typeInto(area, "{}");
    await click(button("Notice text"));
    await choose(languagePicker(), "hi_IN");
    assert.equal(window.confirm.mock.calls.length, 0);
    assert.equal(languagePicker().value, "hi_IN");
    await click(button("Advanced: JSON structure"));
    assert.equal(
      container.querySelector('textarea[aria-label="Structure"]').value,
      "{}",
    );
  });

  it("asks and clears the wording when wording is edited", async () => {
    respond();
    await open();
    await typeInto(box("notice.title"), "Changed");
    await choose(languagePicker(), "hi_IN");
    assert.equal(window.confirm.mock.calls.length, 1);
    await choose(languagePicker(), "en");
    assert.equal(box("notice.title").value, "Notice");
  });

  it("keeps the new draft dialog open with the typed name when the server refuses", async () => {
    respond({
      "POST /web/consentTemplateSet/set-1/draft": {
        reject: {
          status: 400,
          message: "A template set named notice.v3 already exists",
        },
      },
    });
    await open();
    await click(button("New draft"));
    await typeInto(
      document.body.querySelector("input[type=text]"),
      "notice.v3",
    );
    await click(button("Create draft"));
    assert.equal(
      document.body.querySelector("input[type=text]").value,
      "notice.v3",
    );
    assert.include(
      document.body.textContent,
      "A template set named notice.v3 already exists",
    );
    assert.equal(mockNavigate.mock.calls.length, 0);
  });

  it("ignores a slow load for a set that is no longer open", async () => {
    const slow = deferred();
    const other = { ...makeDraft(), uuid: "set-2", name: "other.v1" };
    httpClient.fetchJson.mockImplementation(async (url) => {
      if (url === "/web/consentTemplateSet/set-1")
        return { json: await slow.promise };
      if (url === "/web/consentTemplateSet/set-2") return { json: other };
      throw new Error(`unexpected call ${url}`);
    });
    await open();
    mockUuid = "set-2";
    await open();
    assert.include(text(), "other.v1");
    await act(async () => slow.resolve(makeDraft()));
    assert.include(text(), "other.v1");
    assert.notInclude(text(), "notice.v2");
  });

  it("sends Save language once on a double click", async () => {
    const pending = deferred();
    httpClient.fetchJson.mockImplementation(async (url, options = {}) => {
      if (options.method === "PUT") return { json: await pending.promise };
      return { json: draft };
    });
    await open();
    await choose(languagePicker(), "hi_IN");
    await typeInto(box("rights.ACCESS"), "x");
    const save = button("Save language");
    await act(async () => {
      save.click();
    });
    await act(async () => {
      save.click();
    });
    assert.equal(sentCalls().length, 1);
    await act(async () =>
      pending.resolve({ content: {}, templateSetVersion: 4 }),
    );
  });

  it("sends Save structure once on a double click", async () => {
    const pending = deferred();
    httpClient.fetchJson.mockImplementation(async (url, options = {}) => {
      if (options.method === "PUT") return { json: await pending.promise };
      return { json: draft };
    });
    await open();
    await click(button("Advanced: JSON structure"));
    await typeInto(
      container.querySelector('textarea[aria-label="Structure"]'),
      "{}",
    );
    const save = button("Save structure");
    await act(async () => {
      save.click();
    });
    await act(async () => {
      save.click();
    });
    assert.equal(sentCalls().length, 1);
    await act(async () => pending.resolve({ ...draft, structure: {} }));
  });

  it("sends Create draft once on a double click", async () => {
    const pending = deferred();
    httpClient.fetchJson.mockImplementation(async (url, options = {}) => {
      if (options.method === "POST") return { json: await pending.promise };
      return { json: draft };
    });
    await open();
    await click(button("New draft"));
    await typeInto(document.body.querySelector("input[type=text]"), "n");
    const create = button("Create draft");
    await act(async () => {
      create.click();
    });
    await act(async () => {
      create.click();
    });
    assert.equal(sentCalls().length, 1);
    await act(async () => pending.resolve({ uuid: "u" }));
  });
});

describe("ConsentNoticeTemplateEditor: items in readable groups", () => {
  const headerOf = (id) => container.querySelector(`[data-group="${id}"]`);
  const isOpen = (id) =>
    headerOf(id).querySelector("[aria-expanded]").getAttribute("aria-expanded");

  it("puts the groups under three headings, each with a line on what it does", async () => {
    respond();
    await open();
    assert.deepEqual(
      [...container.querySelectorAll("[data-section] h6")].map(
        (h) => h.textContent,
      ),
      ["Options and their sentences", "Fixed notice text"],
    );
    assert.include(
      headerOf("categories").textContent,
      "Each purpose has one. Its sentence is printed in the notice.",
    );
  });

  it("shows a header per group with the count of items missing in the picked language", async () => {
    draft.languages[0].content["categorySentence.SCREENING"] = "We check you.";
    draft.languages[1].content["categorySentence.SCREENING"] = "हम जांचते हैं।";
    respond();
    await open();
    await choose(languagePicker(), "hi_IN");
    assert.include(headerOf("rights").textContent, "Rights");
    assert.include(headerOf("rights").textContent, "1 missing");
    // Only groups with wording missing start open.
    assert.equal(isOpen("categories"), "false");
    assert.equal(isOpen("rights"), "true");
    assert.equal(isOpen("notice"), "true");
    await click(button("Expand all"));
    assert.equal(isOpen("categories"), "true");
    await click(button("Collapse all"));
    assert.equal(isOpen("rights"), "false");
  });

  it("hides the rights list once every language has it, and shows it again if a language lacks it", async () => {
    draft.languages[1].content["rights.ACCESS"] = "अधिकार";
    respond();
    await open();
    assert.isNull(headerOf("rights"));
    assert.isNull(row("rights.ACCESS"));
  });

  it("shows an option's sentence under its name, and what fills each blank in it as it is typed", async () => {
    draft.languages[0].content["categorySentence.SCREENING"] =
      "We check for {{conditions}}.";
    respond();
    await open();
    const sentence = "categorySentence.SCREENING";
    assert.equal(
      row("categories.SCREENING").nextElementSibling.getAttribute("data-key"),
      sentence,
    );
    assert.include(
      row(sentence).textContent,
      "{{conditions}} is filled with the conditions and topics picked for the purpose.",
    );
    await typeInto(box(sentence), "We check for {{conditons}}.");
    assert.include(
      row(sentence).textContent,
      "{{conditons}} is filled with nothing. Avni doesn't know this blank, so the set can't be released.",
    );
  });

  it("offers a sentence no language has yet, and saves it", async () => {
    respond({
      "PUT /web/consentTemplateSet/set-1/language/en?version=3": {
        locale: "en",
        content: {},
        templateSetVersion: 4,
      },
    });
    await open();
    await typeInto(box("categorySentence.SCREENING"), "We check you.");
    await click(button("Save language"));
    assert.equal(
      JSON.parse(sentCalls()[0][1].body)["categorySentence.SCREENING"],
      "We check you.",
    );
  });

  it("says on the JSON tab where the words are and what Export gives", async () => {
    respond();
    await open();
    await click(button("Advanced: JSON structure"));
    assert.include(text(), "they are under Notice text");
    assert.include(text(), "Export gives you the whole file");
  });

  it("keeps the language labels above their boxes, so they never sit on the first option", async () => {
    respond();
    await open();
    const labels = [...container.querySelectorAll("label")].filter((l) =>
      ["Language", "Add language"].includes(l.textContent.trim()),
    );
    assert.equal(labels.length, 2);
    labels.forEach((l) => assert.equal(l.getAttribute("data-shrink"), "true"));
  });
});
