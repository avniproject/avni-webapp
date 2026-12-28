import { httpClient } from "common/utils/httpClient";
import { readableCode } from "common/utils/readableCode";

// The organisation's own items (avni-server#1140). Refusals come back as {message}: 400, 403, 404 or 409.
const BASE = "/web/consentPersonalDataItem";
// Avni's catalogue, from the latest released wording set. Any signed-in user may read it.
const CATALOGUE = "/web/consentTemplateSet/latest/options?locale=en";

const write = (url, method, body) => httpClient.fetchJson(url, body === undefined ? { method } : { method, body: JSON.stringify(body) });

// The server answers 404 while no wording set is released; that is a state of the server, not a failure.
export const getCatalogue = async () => {
  try {
    const { json } = await httpClient.fetchJson(CATALOGUE);
    const items = (json && json.lists && json.lists.dataItems) || [];
    return { items, unavailable: false };
  } catch (error) {
    if (error && error.status === 404) return { items: [], unavailable: true };
    throw error;
  }
};

export const isRetired = (catalogueItem) => catalogueItem.retired === true || !!catalogueItem.deprecatedIn;

// The groups a new item may be put in: those of the catalogue's current items, each once, by code.
export const groupOptions = (catalogue) =>
  [
    ...new Set(
      catalogue
        .filter((catalogueItem) => !isRetired(catalogueItem))
        .map((catalogueItem) => catalogueItem.group)
        .filter(Boolean),
    ),
  ].sort();

// A group's name in the wording set, or its code in plain words when the set has none.
export const groupName = (catalogue, code) => {
  const named = catalogue.find((catalogueItem) => catalogueItem.group === code && catalogueItem.groupLabel);
  return named ? named.groupLabel : readableCode(code || "");
};

export const listOwnItems = async () => (await httpClient.fetchJson(BASE)).json;

export const getOwnItem = async (uuid) => (await httpClient.fetchJson(`${BASE}/${uuid}`)).json;

export const createOwnItem = async (item) => (await write(BASE, "POST", item)).json;

export const updateOwnItem = async (uuid, item) => (await write(`${BASE}/${uuid}`, "PUT", item)).json;

export const voidOwnItem = async (uuid) => (await write(`${BASE}/${uuid}`, "DELETE")).json;

const STATUS_TEXTS = ["Bad Request", "Not Found", "Forbidden", "Conflict", "Internal Server Error", "Unauthorized"];
const NO_REASON = "The server refused this without a reason.";

export const refusalMessage = (error) => {
  const message = error && typeof error.message === "string" ? error.message.trim() : "";
  return message === "" || STATUS_TEXTS.includes(message) ? NO_REASON : message;
};
