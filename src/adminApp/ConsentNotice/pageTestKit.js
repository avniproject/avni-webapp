import { act } from "react";
import { httpClient } from "common/utils/httpClient";
import { PERSON, contact, draft, operationalModules, options, publishedNotice } from "./fixtures";

// The calls the Consent Notices page makes, answered from a table; anything not in it fails the test loudly.
export const editor = { privileges: [{ privilegeType: "EditConsentNotice" }] };
export const viewer = { privileges: [{ privilegeType: "EditSubjectType" }] };

export const live = (overrides = {}) =>
  draft({
    uuid: "v1",
    status: "live",
    versionLabel: "2026.1.0",
    versionOrder: 1,
    clonedFromUuid: null,
    publishedDateTime: "2026-12-01T10:00:00.000Z",
    publishedNoticeUuid: "n1",
    reconsentRequired: true,
    completeLanguages: ["en"],
    version: 1,
    ...overrides,
  });

export const summaryOf = (version) => {
  const { purposes, recipients, warnings, ...summary } = version;
  return summary;
};

export const noChanges = () => ({
  liveVersionUuid: "v1",
  liveVersionLabel: "2026.1.0",
  changes: [],
  suggestedLabel: "2026.1.1",
  suggestedReconsent: false,
});

// A draft cloned from a live version: what the page loads by default.
export const routesFor = ({ versions, trees = {}, changes = noChanges(), theContact = contact() } = {}) => {
  const theDraft = draft();
  const list = versions || [summaryOf(theDraft), summaryOf(live())];
  const routes = {
    "GET /web/operationalModules/": operationalModules(),
    [`GET /web/consentNoticeVersion?subjectTypeUuid=${PERSON}`]: list,
    "GET /web/consentTemplateSet/ts1/options?locale=en": options(),
    "GET /web/consentTemplateSet/latest/options?locale=en": options(),
    "GET /web/organisationConfig": { organisationConfig: { dataProtectionContact: theContact } },
    "GET /web/consentPersonalDataItem": [{ uuid: "di1", name: "Ration shop visits", groupCode: "SOCIAL", voided: false }],
    "GET /web/consentNoticeVersion/v2": theDraft,
    "GET /web/consentNoticeVersion/v1": live(),
    "GET /web/consentNoticeVersion/v2/changes": changes,
    [`GET /web/publishedConsentNotice/live?subjectTypeUuid=${PERSON}`]: publishedNotice(),
  };
  Object.entries(trees).forEach(([uuid, tree]) => (routes[`GET /web/consentNoticeVersion/${uuid}`] = tree));
  return routes;
};

// A route's answer is a value, an Error to throw, or a function of the request body returning either.
export const answer = (routes) =>
  httpClient.fetchJson.mockImplementation(async (url, request = {}) => {
    const key = `${request.method || "GET"} ${url}`;
    if (!(key in routes)) throw new Error(`unexpected call ${key}`);
    let reply = routes[key];
    if (typeof reply === "function") reply = await reply(request.body === undefined ? undefined : JSON.parse(request.body));
    if (reply instanceof Error) throw reply;
    return { json: reply };
  });

export const sent = () =>
  httpClient.fetchJson.mock.calls
    .filter(([, request]) => request && request.method)
    .map(([url, request]) => ({ method: request.method, url, body: request.body && JSON.parse(request.body) }));

export const buttonNamed = (label) => [...document.body.querySelectorAll("button")].find((button) => button.textContent.trim() === label);
export const tabNamed = (label) => [...document.body.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent.trim() === label);
export const click = async (element) => act(async () => element.click());
export const field = (label) => document.body.querySelector(`[aria-label="${label}"]`);
export const fields = (label) => [...document.body.querySelectorAll(`[aria-label="${label}"]`)];

export const typeInto = async (input, value) =>
  act(async () => {
    const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

export const choose = async (select, value) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });

// react-select: open the menu of the picker whose input carries this aria-label, and read or pick its options.
const openMenu = async (label) =>
  act(async () => {
    const input = field(label);
    input.focus();
    input.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
export const menuOptions = async (label) => {
  await openMenu(label);
  return [...document.querySelectorAll('[role="option"]')].map((option) => option.textContent);
};
export const pick = async (label, text) => {
  await openMenu(label);
  const option = [...document.querySelectorAll('[role="option"]')].find((candidate) => candidate.textContent === text);
  if (!option) throw new Error(`No option ${text} in ${label}`);
  await act(async () => option.click());
};

// A promise the test resolves when it chooses, to hold a request open.
export const deferred = () => {
  let resolve;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
};
