import { httpClient } from "common/utils/httpClient";
import { refusalMessage } from "../ConsentNoticeTemplate/ConsentTemplateSetApi";

// The four consent keys in a subject type's settings. The first two match SubjectType.settingKeys in the shared
// models; the two guardian keys are not in openchs-models 1.33.92, so they are named here.
export const CONSENT_SETTING_KEYS = {
  consentRequired: "consentRequired",
  consentSwitchedOnDateTime: "consentSwitchedOnDateTime",
  minorGuardianAllowed: "minorGuardianAllowed",
  disabilityGuardianAllowed: "disabilityGuardianAllowed",
};

const NO_REASON = "The server refused this without a reason. Check the subject type's notice and Consent form, then try again.";

// Saves the switch and both guardian options through their own call (avniproject/avni-server#1145). All three are
// sent every time. The date consent was first switched on is set by the server and never sent from here.
// The reply carries all four keys as the server now stores them.
export const saveConsentSwitch = async (subjectTypeUuid, values) => {
  const body = {
    consentRequired: !!values.consentRequired,
    minorGuardianAllowed: !!values.minorGuardianAllowed,
    disabilityGuardianAllowed: !!values.disabilityGuardianAllowed,
  };
  const { json } = await httpClient.fetchJson(`/web/subjectType/${encodeURIComponent(subjectTypeUuid)}/consent`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
  return json || {};
};

const NOT_SUPPORTED = "This server does not support consent yet. Ask your Avni support team to update it.";

const UNREACHABLE = "Could not reach the server. Check the connection and try again.";

export const consentSwitchRefusalMessage = (error) => {
  // An error with no status never got an answer from the server (the browser's "Failed to fetch").
  if (error && typeof error.status !== "number") return UNREACHABLE;
  const message = refusalMessage(error, NO_REASON);
  // A 404 that says nothing means the server has no consent route at all.
  return message === NO_REASON && error && error.status === 404 ? NOT_SUPPORTED : message;
};
