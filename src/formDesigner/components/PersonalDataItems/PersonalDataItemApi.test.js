import { HttpError } from "react-admin";
import { httpClient } from "common/utils/httpClient";
import {
  createOwnItem,
  getCatalogue,
  getOwnItem,
  groupOptions,
  isRetired,
  listOwnItems,
  refusalMessage,
  updateOwnItem,
  voidOwnItem,
} from "./PersonalDataItemApi";

jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn() },
}));

const BASE = "/web/consentPersonalDataItem";
const item = {
  uuid: "di1",
  name: "Ration shop visits",
  groupCode: "SOCIAL_AND_ECONOMIC",
  isSensitive: false,
  translations: {},
  voided: false,
};

beforeEach(() => {
  httpClient.fetchJson.mockReset();
  httpClient.fetchJson.mockResolvedValue({ json: item });
});

describe("Avni's catalogue of personal data items", () => {
  it("asks for the latest released catalogue in English", async () => {
    const dataItems = [{ code: "FULL_NAME", label: "Full name", group: "IDENTITY" }];
    httpClient.fetchJson.mockResolvedValue({
      json: { templateSet: {}, locale: "en", lists: { dataItems } },
    });
    expect(await getCatalogue()).toEqual({ items: dataItems, unavailable: false });
    expect(httpClient.fetchJson).toHaveBeenCalledWith("/web/consentTemplateSet/latest/options?locale=en");
  });

  it("returns no catalogue items when the server has no released wording set", async () => {
    httpClient.fetchJson.mockRejectedValue(new HttpError("Consent template set latest not found", 404, {}));
    expect(await getCatalogue()).toEqual({ items: [], unavailable: true });
  });

  it("passes any other refusal on", async () => {
    httpClient.fetchJson.mockRejectedValue(new HttpError("Consent template set notice.v1 has no en wording", 400, {}));
    await expect(getCatalogue()).rejects.toThrow("has no en wording");
  });

  it("returns no items when the released set has no data items", async () => {
    httpClient.fetchJson.mockResolvedValue({ json: { lists: {} } });
    expect(await getCatalogue()).toEqual({ items: [], unavailable: false });
  });

  it("lists groups once each, sorted, leaving out retired items", () => {
    const groups = groupOptions([
      { code: "A", group: "IDENTITY" },
      { code: "B", group: "HEALTH" },
      { code: "C", group: "IDENTITY" },
      { code: "D", group: "OLD_GROUP", retired: true, deprecatedIn: "notice.v2" },
      { code: "E" },
    ]);
    expect(groups).toEqual(["HEALTH", "IDENTITY"]);
  });

  it("calls an item retired when the server marks it retired or names the set that retired it", () => {
    expect(isRetired({ retired: true })).toEqual(true);
    expect(isRetired({ retired: false, deprecatedIn: "notice.v2" })).toEqual(true);
    expect(isRetired({ retired: false, deprecatedIn: null })).toEqual(false);
  });
});

describe("The organisation's own personal data items", () => {
  it("lists them", async () => {
    httpClient.fetchJson.mockResolvedValue({ json: [item] });
    expect(await listOwnItems()).toEqual([item]);
    expect(httpClient.fetchJson).toHaveBeenCalledWith(BASE);
  });

  it("opens one", async () => {
    expect(await getOwnItem("di1")).toEqual(item);
    expect(httpClient.fetchJson).toHaveBeenCalledWith(`${BASE}/di1`);
  });

  it("creates one with a POST", async () => {
    const body = { name: "Ration shop visits", groupCode: "SOCIAL_AND_ECONOMIC", isSensitive: true };
    expect(await createOwnItem(body)).toEqual(item);
    expect(httpClient.fetchJson).toHaveBeenCalledWith(BASE, {
      method: "POST",
      body: JSON.stringify(body),
    });
  });

  it("saves one with a PUT to its uuid", async () => {
    const body = { name: "Ration", groupCode: "SOCIAL_AND_ECONOMIC", isSensitive: false, translations: {} };
    await updateOwnItem("di1", body);
    expect(httpClient.fetchJson).toHaveBeenCalledWith(`${BASE}/di1`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  });

  it("voids one with a DELETE to its uuid", async () => {
    expect(await voidOwnItem("di1")).toEqual(item);
    expect(httpClient.fetchJson).toHaveBeenCalledWith(`${BASE}/di1`, { method: "DELETE" });
  });
});

describe("A refusal", () => {
  it("reads as the server's message", () => {
    expect(refusalMessage(new HttpError("The name Ration shop visits is already used", 409, {}))).toEqual(
      "The name Ration shop visits is already used",
    );
  });

  it("reads as a plain sentence when the server gave no reason", () => {
    expect(refusalMessage(new HttpError("Conflict", 409, ""))).toEqual("The server refused this without a reason.");
  });
});
