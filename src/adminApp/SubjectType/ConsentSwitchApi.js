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

export const consentSwitchRefusalMessage = (error) => refusalMessage(error, NO_REASON);
