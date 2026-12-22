import { httpClient } from "common/utils/httpClient";
import {
  addLanguage,
  createDraftFrom,
  exportSet,
  getSet,
  importSet,
  listSets,
  releaseSet,
  saveLanguage,
  saveStructure,
  refusalMessage,
  isStaleCopyRefusal,
} from "./ConsentTemplateSetApi";

jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn(), downloadFile: jest.fn() },
}));

const BASE = "/web/consentTemplateSet";

beforeEach(() => {
  httpClient.fetchJson.mockReset();
  httpClient.downloadFile.mockReset();
  httpClient.fetchJson.mockResolvedValue({ json: { answered: true } });
});

describe("ConsentTemplateSetApi", () => {
  it("lists sets", async () => {
    httpClient.fetchJson.mockResolvedValue({ json: [{ uuid: "a" }] });
    expect(await listSets()).toEqual([{ uuid: "a" }]);
    expect(httpClient.fetchJson).toHaveBeenCalledWith(BASE);
  });

  it("opens a set", async () => {
    await getSet("set-1");
    expect(httpClient.fetchJson).toHaveBeenCalledWith(`${BASE}/set-1`);
  });

  it("starts a draft from a set with a name", async () => {
    await createDraftFrom("set-1", "notice.v2");
    expect(httpClient.fetchJson).toHaveBeenCalledWith(`${BASE}/set-1/draft`, {
      method: "POST",
      body: JSON.stringify({ name: "notice.v2" }),
    });
  });

  it("saves the structure with the version", async () => {
    const structure = { rights: { ACCESS: {} } };
    await saveStructure("set-1", 3, structure);
    expect(httpClient.fetchJson).toHaveBeenCalledWith(`${BASE}/set-1/structure?version=3`, {
      method: "PUT",
      body: JSON.stringify(structure),
    });
  });

  it("saves a language with the version", async () => {
    httpClient.fetchJson.mockResolvedValue({ json: { locale: "hi_IN", templateSetVersion: 4 } });
    const reply = await saveLanguage("set-1", 3, "hi_IN", { a: "b" });
    expect(httpClient.fetchJson).toHaveBeenCalledWith(`${BASE}/set-1/language/hi_IN?version=3`, {
      method: "PUT",
      body: JSON.stringify({ a: "b" }),
    });
    expect(reply.templateSetVersion).toBe(4);
  });

  it("adds a language by saving it empty", async () => {
    await addLanguage("set-1", 3, "mr_IN");
    expect(httpClient.fetchJson).toHaveBeenCalledWith(`${BASE}/set-1/language/mr_IN?version=3`, {
      method: "PUT",
      body: "{}",
    });
  });

  it("releases with the version", async () => {
    await releaseSet("set-1", 3);
    expect(httpClient.fetchJson).toHaveBeenCalledWith(`${BASE}/set-1/release?version=3`, { method: "POST" });
  });

  it("imports the file's JSON, with a version only when replacing a draft", async () => {
    const file = { name: "n", structure: {}, languages: {} };
    await importSet(file);
    expect(httpClient.fetchJson).toHaveBeenLastCalledWith(`${BASE}/import`, {
      method: "POST",
      body: JSON.stringify(file),
    });
    await importSet(file, 5);
    expect(httpClient.fetchJson).toHaveBeenLastCalledWith(`${BASE}/import?version=5`, {
      method: "POST",
      body: JSON.stringify(file),
    });
  });

  it("exports to <name>.json with the server's character rule", async () => {
    httpClient.downloadFile.mockResolvedValue();
    await exportSet("set-1", "notice v2");
    expect(httpClient.downloadFile).toHaveBeenCalledWith(`${BASE}/set-1/export`, "notice_v2.json");
    await exportSet("set-1", "notice.v1");
    expect(httpClient.downloadFile).toHaveBeenLastCalledWith(`${BASE}/set-1/export`, "notice.v1.json");
  });

  it("says why a download failed", async () => {
    httpClient.downloadFile.mockRejectedValue({ response: { status: 403 }, message: "Request failed" });
    await expect(exportSet("set-1", "notice.v1")).rejects.toThrow("Could not download notice.v1: 403");
  });

  it("passes the server's message through on a refusal", async () => {
    const message = "Consent template set notice.v1 is released and can't be changed. Start a new draft from it instead";
    httpClient.fetchJson.mockRejectedValue({ status: 400, message });
    await expect(saveLanguage("set-1", 3, "en", {})).rejects.toMatchObject({ message });
  });
});

describe("refusalMessage", () => {
  it("keeps the server's message", () => {
    expect(refusalMessage({ status: 400, message: "Reason." })).toBe("Reason.");
  });
  it("gives a fallback sentence when the refusal has no message", () => {
    const fallback = "The server refused this without a reason. Check the set's wording, then try again.";
    expect(refusalMessage({ status: 400, message: "" })).toBe(fallback);
    expect(refusalMessage({ status: 400, message: "Bad Request", statusText: "Bad Request" })).toBe(fallback);
    expect(refusalMessage({ status: 400 })).toBe(fallback);
  });
});

describe("isStaleCopyRefusal", () => {
  it("recognises the changed-by-someone-else refusal", () => {
    expect(
      isStaleCopyRefusal({
        message:
          "Consent template set x was changed by someone else since you opened it (your copy is version 3, it is now version 4). Reload it and make your change again",
      }),
    ).toBe(true);
    expect(isStaleCopyRefusal({ message: "other" })).toBe(false);
  });
});
