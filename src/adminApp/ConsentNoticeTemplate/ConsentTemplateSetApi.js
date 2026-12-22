import { httpClient } from "common/utils/httpClient";

const BASE = "/web/consentTemplateSet";

const write = (url, method, body) => httpClient.fetchJson(url, body === undefined ? { method } : { method, body: JSON.stringify(body) });

export const listSets = async () => (await httpClient.fetchJson(BASE)).json;

export const getSet = async (uuid) => (await httpClient.fetchJson(`${BASE}/${uuid}`)).json;

export const createDraftFrom = async (uuid, name) => (await write(`${BASE}/${uuid}/draft`, "POST", { name })).json;

export const saveStructure = async (uuid, version, structure) =>
  (await write(`${BASE}/${uuid}/structure?version=${version}`, "PUT", structure)).json;

// The reply carries the set's new version as templateSetVersion, not version.
export const saveLanguage = async (uuid, version, locale, content) =>
  (await write(`${BASE}/${uuid}/language/${locale}?version=${version}`, "PUT", content)).json;

// The server creates the language when it is saved and does not exist yet.
export const addLanguage = (uuid, version, locale) => saveLanguage(uuid, version, locale, {});

export const releaseSet = async (uuid, version) => (await write(`${BASE}/${uuid}/release?version=${version}`, "POST")).json;

// A version is sent only when replacing a draft of the same name.
export const importSet = async (exported, version) =>
  (await write(version === undefined ? `${BASE}/import` : `${BASE}/import?version=${version}`, "POST", exported)).json;

// The server names the download the same way (ConsentTemplateSetController.export).
export const exportFileName = (name) => `${name.replace(/[^A-Za-z0-9._-]/g, "_")}.json`;

export const exportSet = async (uuid, name) => {
  try {
    await httpClient.downloadFile(`${BASE}/${uuid}/export`, exportFileName(name));
  } catch (error) {
    const status = (error && error.response && error.response.status) || (error && error.status) || "no answer";
    throw new Error(`Could not download ${name}: ${status}`);
  }
};

const STATUS_TEXTS = ["Bad Request", "Not Found", "Forbidden", "Internal Server Error", "Unauthorized"];
const NO_REASON = "The server refused this without a reason. Check the set's wording, then try again.";

// Other consent screens share this with their own sentence for a refusal that carries no reason.
export const refusalMessage = (error, fallback = NO_REASON) => {
  const message = error && typeof error.message === "string" ? error.message.trim() : "";
  return message === "" || STATUS_TEXTS.includes(message) ? fallback : message;
};

export const isStaleCopyRefusal = (error) =>
  !!error && typeof error.message === "string" && error.message.includes("was changed by someone else since you opened it");
