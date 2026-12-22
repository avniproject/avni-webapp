import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import ConsentNoticeTemplateEditor from "./ConsentNoticeTemplateEditor";
import { httpClient } from "common/utils/httpClient";

const mockNavigate = jest.fn();

jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn(), downloadFile: jest.fn() },
}));
jest.mock("react-router-dom", () => ({
  useParams: () => ({ uuid: "set-1" }),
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
    assert.deepEqual(keys, [
      "categories.SCREENING",
      "rights.ACCESS",
      "notice.title",
    ]);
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
