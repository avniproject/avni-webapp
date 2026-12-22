import { useEffect, useRef, useState } from "react";
import { Typography } from "@mui/material";
import { AvniSwitch } from "../../common/components/AvniSwitch";
import {
  CONSENT_SETTING_KEYS,
  consentSwitchRefusalMessage,
  saveConsentSwitch,
} from "./ConsentSwitchApi";

const CONTROLS = [
  {
    key: CONSENT_SETTING_KEYS.consentRequired,
    label: "Ask for consent before registration",
    toolTipKey: "APP_DESIGNER_SUBJECT_TYPE_CONSENT_REQUIRED",
  },
  {
    key: CONSENT_SETTING_KEYS.minorGuardianAllowed,
    label: "Parent or lawful guardian of a minor (under 18)",
    toolTipKey: "APP_DESIGNER_SUBJECT_TYPE_MINOR_GUARDIAN_ALLOWED",
  },
  {
    key: CONSENT_SETTING_KEYS.disabilityGuardianAllowed,
    label: "Lawful guardian of a person with disability",
    toolTipKey: "APP_DESIGNER_SUBJECT_TYPE_DISABILITY_GUARDIAN_ALLOWED",
  },
];

/**
 * The consent switch and the two guardian options (avniproject/avni-webapp#1872).
 *
 * Each change is saved at once through its own call, never through the page's Save: an old copy of the page saved
 * later must not switch consent off or lose the date it was first switched on. On success the page's copy takes
 * all four values from the reply; on a refusal nothing changes and the server's sentence is shown.
 */
export const ConsentSettings = ({ subjectType, dispatch }) => {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const mounted = useRef(true);
  const shownUuid = useRef(subjectType.uuid);
  const settings = subjectType.settings || {};

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    shownUuid.current = subjectType.uuid;
    setMessage("");
  }, [subjectType.uuid]);

  const onChange = async (key, checked) => {
    const callUuid = subjectType.uuid;
    const isStale = () => !mounted.current || shownUuid.current !== callUuid;
    const next = {
      consentRequired: !!settings.consentRequired,
      minorGuardianAllowed: !!settings.minorGuardianAllowed,
      disabilityGuardianAllowed: !!settings.disabilityGuardianAllowed,
      [key]: checked,
    };
    setBusy(true);
    setMessage("");
    try {
      const answer = await saveConsentSwitch(callUuid, next);
      if (isStale()) return;
      // Only a plain object is read as the server's values; anything else falls back to what was sent.
      const reply =
        answer && typeof answer === "object" && !Array.isArray(answer)
          ? answer
          : {};
      Object.values(CONSENT_SETTING_KEYS).forEach((setting) => {
        if (setting in reply)
          dispatch({
            type: "settings",
            payload: { setting, value: reply[setting] },
          });
        else if (setting in next)
          dispatch({
            type: "settings",
            payload: { setting, value: next[setting] },
          });
      });
    } catch (error) {
      if (!isStale()) setMessage(consentSwitchRefusalMessage(error));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <div>
      {CONTROLS.map(({ key, label, toolTipKey }) => (
        <AvniSwitch
          key={key}
          checked={!!settings[key]}
          disabled={busy}
          onChange={(event) => onChange(key, event.target.checked)}
          name={label}
          toolTipKey={toolTipKey}
        />
      ))}
      {message && (
        <Typography role="alert" variant="body2" sx={{ color: "error.main" }}>
          {message}
        </Typography>
      )}
    </div>
  );
};
