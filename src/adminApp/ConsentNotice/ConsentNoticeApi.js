import { httpClient } from "common/utils/httpClient";
import { isStaleCopyRefusal, refusalMessage as templateRefusalMessage } from "../ConsentNoticeTemplate/ConsentTemplateSetApi";
import { listOwnItems } from "../../formDesigner/components/PersonalDataItems/PersonalDataItemApi";

// Every call the Consent Notices page makes, in one place, so a change in the server's contract is a one-file edit.
// Routes: avni-server#1144 (list, clone, publish), #1140 (start from a domain sample, read and save the whole draft,
// item-by-item refusals), #1155 (changes since the live version). Refusals are {message}; a refused save adds
// problems [{elementType, elementUuid, field, message}].
const BASE = "/web/consentNoticeVersion";

const write = (url, method, body) => httpClient.fetchJson(url, body === undefined ? { method } : { method, body: JSON.stringify(body) });

// Only a released set answers; a draft set answers 404.
export const getOptions = async (templateSetUuid) =>
  (await httpClient.fetchJson(`/web/consentTemplateSet/${templateSetUuid || "latest"}/options?locale=en`)).json;

export const getContact = async () => {
  const { json } = await httpClient.fetchJson("/web/organisationConfig");
  return (json && json.organisationConfig && json.organisationConfig.dataProtectionContact) || null;
};

export const listVersions = async (subjectTypeUuid) =>
  (await httpClient.fetchJson(`${BASE}?subjectTypeUuid=${encodeURIComponent(subjectTypeUuid)}`)).json;

// Domain codes are upper case (HEALTH), the domain sample's code. The answer is the whole draft.
export const createDraft = async (subjectTypeUuid, domain) =>
  (await write(`${BASE}?subjectTypeUuid=${encodeURIComponent(subjectTypeUuid)}&domain=${encodeURIComponent(domain)}`, "POST")).json;

export const getVersion = async (uuid) => (await httpClient.fetchJson(`${BASE}/${uuid}`)).json;

// The whole notice, with the version it was read at; the server refuses a stale one.
export const saveVersion = async (uuid, notice) => (await write(`${BASE}/${uuid}`, "PUT", notice)).json;

export const cloneVersion = async (uuid) => (await write(`${BASE}/${uuid}/clone`, "POST")).json;

export const publishVersion = async (uuid, { versionLabel, reconsentRequired, version }) =>
  (await write(`${BASE}/${uuid}/publish`, "POST", { versionLabel, reconsentRequired, version })).json;

// The live notice with its text as published ({documents: {en: {sections}}}).
export const getLiveNotice = async (subjectTypeUuid) =>
  (await httpClient.fetchJson(`/web/publishedConsentNotice/live?subjectTypeUuid=${encodeURIComponent(subjectTypeUuid)}`)).json;

export const getChanges = async (uuid) => (await httpClient.fetchJson(`${BASE}/${uuid}/changes`)).json;

export const listOrgDataItems = listOwnItems;

const NO_REASON = "The server refused this without a reason. Check the notice, then try again.";

export const refusalMessage = (error) => templateRefusalMessage(error, NO_REASON);

export { isStaleCopyRefusal };

export const isDraftExistsRefusal = (error) =>
  !!error && typeof error.message === "string" && error.message.startsWith("A draft already exists for");

// HttpError(message, status, body): body is the parsed JSON when the server sent JSON.
export const problemsOf = (error) => {
  const body = error && error.body;
  return body && typeof body === "object" && Array.isArray(body.problems) ? body.problems : [];
};
