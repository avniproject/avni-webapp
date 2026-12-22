import { useState, useEffect } from "react";
import { styled } from "@mui/material/styles";
import {
  Typography,
  Accordion,
  AccordionDetails,
  Box,
  Input,
} from "@mui/material";
import { AddressLevelSetting } from "./AddressLevelSetting";
import { AvniSwitch } from "../../common/components/AvniSwitch";
import { ValidFormat } from "./ValidFormat";
import { CustomisedAccordionSummary } from "../components/CustomisedExpansionPanelSummary";
import { findFormUuidForSubjectType } from "../domain/formMapping";
import { httpClient as http } from "../../common/utils/httpClient";
import { forEach, get, includes, isEmpty, omit } from "lodash";
import { OptionSelect } from "./OptionSelect";
import { AvniFormLabel } from "../../common/components/AvniFormLabel";
import Types, { SubjectTypeType } from "./Types";
import AttendanceSettings from "./AttendanceSettings";
import { RemovalReasonConceptPicker } from "./RemovalReasonConceptPicker";
import { ConsentSettings } from "./ConsentSettings";
import { CONSENT_SETTING_KEYS } from "./ConsentSwitchApi";

const StyledBox = styled(Box)(({ theme }) => ({
  marginTop: theme.spacing(2),
  marginRight: theme.spacing(2),
}));

const CustomAccordion = styled(Accordion)(({ theme }) => ({
  border: "1px solid rgba(0,0,0,.125)",
  borderRadius: theme.shape.borderRadius,
  boxShadow: "none",
  maxWidth: "75%",
}));
CustomAccordion.muiName = "Accordion";

const CustomAccordionDetails = styled(AccordionDetails)(({ theme }) => ({
  marginTop: 10,
  marginBottom: 10,
  padding: theme.spacing(2),
  display: "block",
}));
CustomAccordionDetails.muiName = "AccordionDetails";

const StyledSettingsContainer = styled("div")({
  display: "flex",
  flexDirection: "column",
  justifyContent: "space-between",
});

const StyledInput = styled(Input)({
  width: "100%",
  "& .MuiInputBase-input": {
    // Ensure empty string instead of null
    '&[value="null"]': {
      content: '""',
    },
  },
});

const StyledSyncSettingsBox = styled(Box)(({ theme }) => ({
  marginTop: theme.spacing(3),
  marginBottom: theme.spacing(2),
  padding: theme.spacing(2),
  border: "1px solid #e1e1e1",
}));

const StyledSyncSettingsTypography = styled(Typography)(({ theme }) => ({
  marginBottom: theme.spacing(1),
}));

const syncAttributeDataTypes = ["Numeric", "Coded", "Text"];
export const syncByLocationTurningOnMessage =
  "Sync by location is off for this subject type. It is required for every subject type except User, so saving will turn it on, and users will be asked to reset their sync. This might take time depending on the data.";
export const AdvancedSettings = ({
  subjectType,
  dispatch,
  locationTypes,
  formMappings,
  isEdit,
  syncByLocationTurningOn,
  // The type as saved, passed only by the edit page. The consent controls go by it rather than by the type field,
  // which can be changed on the page before Save. Absent when creating, so the controls never show there.
  savedSubjectTypeType,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [syncAttributes, setSyncAttributes] = useState([]);
  const formUuid = findFormUuidForSubjectType(subjectType, formMappings);
  const changeSyncAttribute = (name, value) =>
    dispatch({ type: "syncAttribute", payload: { name, value } });

  const onSyncConceptChange = (name, value) => {
    const syncAttributeChangeMessage =
      "Changing sync attributes will ask the users to reset their sync. This might take time depending on the data.";
    const decisionConceptSyncAttributeAlert =
      "Make sure to set the value of the selected decision concept to sync the subject to mobile app.";
    if (
      includes(
        syncAttributes
          .filter((concept) => concept.isDecisionConcept)
          .map((concept) => concept.value),
        value,
      )
    ) {
      window.confirm(decisionConceptSyncAttributeAlert);
    }
    if (!isEdit) {
      changeSyncAttribute(name, value);
    } else if (window.confirm(syncAttributeChangeMessage)) {
      changeSyncAttribute(name, value);
    }
  };

  useEffect(() => {
    if (formUuid) {
      http.get(`/forms/export?formUUID=${formUuid}`).then((response) => {
        const form = response.data;
        const syncAttributes = [];
        forEach(form.formElementGroups, (feg) => {
          forEach(feg.formElements, (fe) => {
            const concept = fe.concept;
            if (
              !feg.voided &&
              !fe.voided &&
              fe.mandatory &&
              includes(syncAttributeDataTypes, concept.dataType)
            ) {
              syncAttributes.push({ label: concept.name, value: concept.uuid });
            }
          });
        });
        forEach(form.decisionConcepts, (concept) => {
          if (includes(syncAttributeDataTypes, concept.dataType)) {
            syncAttributes.push({
              label: concept.name,
              value: concept.uuid,
              isDecisionConcept: true,
            });
          }
        });
        setSyncAttributes(syncAttributes);
      });
    }
  }, [formUuid]);

  return (
    <StyledBox sx={{ width: "100%" }}>
      <CustomAccordion
        square
        expanded={expanded}
        onChange={() => setExpanded((expanded) => !expanded)}
      >
        <CustomisedAccordionSummary>
          <Typography>Advanced settings</Typography>
        </CustomisedAccordionSummary>
        <CustomAccordionDetails>
          <StyledSettingsContainer>
            <AddressLevelSetting
              levelUUIDs={subjectType.locationTypeUUIDs}
              setLevelUUIDs={(uuids) =>
                dispatch({ type: "locationTypes", payload: uuids })
              }
              locationTypes={locationTypes}
            />
            <AvniSwitch
              switchFirst
              checked={!!subjectType.allowEmptyLocation}
              onChange={(event) =>
                dispatch({
                  type: "allowEmptyLocation",
                  payload: event.target.checked,
                })
              }
              name="Allow Empty Location"
              toolTipKey={"APP_DESIGNER_SUBJECT_TYPE_ALLOW_EMPTY_LOCATION"}
            />
            <AvniSwitch
              switchFirst
              checked={!!subjectType.uniqueName}
              onChange={(event) =>
                dispatch({ type: "uniqueName", payload: event.target.checked })
              }
              name="Unique Name"
              toolTipKey={"APP_DESIGNER_SUBJECT_TYPE_UNIQUE_NAME"}
            />
            <AvniSwitch
              switchFirst
              checked={!!subjectType.allowProfilePicture}
              onChange={(event) =>
                dispatch({
                  type: "allowProfilePicture",
                  payload: event.target.checked,
                })
              }
              name="Allow Profile Picture"
              toolTipKey={"APP_DESIGNER_SUBJECT_TYPE_ALLOW_PROFILE_PICTURE"}
            />
            <p />
            <ValidFormat
              subjectType={subjectType}
              dispatch={dispatch}
              regexLabel={
                subjectType.type === "Person"
                  ? "First Name Regex"
                  : "Name Regex"
              }
              regexToolTipKey={"APP_DESIGNER_FIRST_NAME_REGEX"}
              regexID={"validFirstNameRegex"}
              descKeyLabel={
                subjectType.type === "Person"
                  ? "First Name Validation Description Key"
                  : "Name Validation Description Key"
              }
              descToolTipKey={"APP_DESIGNER_FIRST_NAME_DESCRIPTION_KEY"}
              descID={"validFirstNameDescriptionKey"}
              propertyName={"validFirstNameFormat"}
            />
            {subjectType.type === "Person" && (
              <>
                <p />
                <AvniSwitch
                  checked={!!subjectType.allowMiddleName}
                  onChange={(event) =>
                    dispatch({
                      type: "allowMiddleName",
                      payload: event.target.checked,
                    })
                  }
                  name="Allow middle name"
                  toolTipKey={"APP_DESIGNER_SUBJECT_TYPE_ALLOW_MIDDLE_NAME"}
                />
                <p />
                {subjectType.allowMiddleName && (
                  <>
                    <ValidFormat
                      subjectType={subjectType}
                      dispatch={dispatch}
                      regexLabel={
                        subjectType.type === "Person"
                          ? "Middle Name Regex"
                          : "Name Regex"
                      }
                      regexToolTipKey={
                        "APP_DESIGNER_SUBJECT_TYPE_MIDDLE_NAME_REGEX"
                      }
                      regexID={"validMiddleNameRegex"}
                      descKeyLabel={"Middle Name Validation Description Key"}
                      descToolTipKey={
                        "APP_DESIGNER_MIDDLE_NAME_DESCRIPTION_KEY"
                      }
                      descID={"validMiddleNameDescriptionKey"}
                      propertyName={"validMiddleNameFormat"}
                    />
                  </>
                )}
                <p />
                <AvniSwitch
                  checked={!!subjectType.lastNameOptional}
                  onChange={(event) =>
                    dispatch({
                      type: "lastNameOptional",
                      payload: event.target.checked,
                    })
                  }
                  name="Last Name Optional"
                  toolTipKey={"APP_DESIGNER_SUBJECT_TYPE_LAST_NAME_OPTIONAL"}
                />
                <p />
                <ValidFormat
                  subjectType={subjectType}
                  dispatch={dispatch}
                  regexLabel={"Last Name Regex"}
                  regexToolTipKey={"APP_DESIGNER_LAST_NAME_REGEX"}
                  regexID={"validLastNameRegex"}
                  descKeyLabel={"Last Name Validation Description Key"}
                  descToolTipKey={"APP_DESIGNER_LAST_NAME_DESCRIPTION_KEY"}
                  descID={"validLastNameDescriptionKey"}
                  propertyName={"validLastNameFormat"}
                />
              </>
            )}
            <p />
            <AvniFormLabel
              label={"Name help text"}
              toolTipKey={"APP_DESIGNER_NAME_HELP_TEXT"}
            />
            <StyledInput
              multiline
              id={"nameHelpText"}
              value={get(subjectType, `nameHelpText`) || ""}
              onChange={(event) =>
                dispatch({ type: "nameHelpText", payload: event.target.value })
              }
            />
            {Types.offersConsent(savedSubjectTypeType) && (
              <ConsentSettings subjectType={subjectType} dispatch={dispatch} />
            )}
            {/* The consent keys do not count: switching consent on must not bring these two switches into view. */}
            {!isEmpty(
              omit(subjectType.settings, Object.values(CONSENT_SETTING_KEYS)),
            ) && (
              <div>
                <AvniSwitch
                  checked={!!subjectType.settings.displayRegistrationDetails}
                  onChange={(event) =>
                    dispatch({
                      type: "settings",
                      payload: {
                        setting: "displayRegistrationDetails",
                        value: event.target.checked,
                      },
                    })
                  }
                  name="Display Registration Details"
                  toolTipKey={
                    "APP_DESIGNER_SUBJECT_TYPE_DISPLAY_REGISTRATION_DETAILS"
                  }
                />
                <AvniSwitch
                  checked={!!subjectType.settings.displayPlannedEncounters}
                  onChange={(event) =>
                    dispatch({
                      type: "settings",
                      payload: {
                        setting: "displayPlannedEncounters",
                        value: event.target.checked,
                      },
                    })
                  }
                  name="Display Planned Encounters"
                  toolTipKey={
                    "APP_DESIGNER_SUBJECT_TYPE_DISPLAY_PLANNED_ENCOUNTERS"
                  }
                />
                {Types.isGroup(subjectType.type) && (
                  <RemovalReasonConceptPicker
                    subjectType={subjectType}
                    dispatch={dispatch}
                  />
                )}
              </div>
            )}
            <StyledSyncSettingsBox component="div">
              <StyledSyncSettingsTypography variant="subtitle1">
                {"Sync Settings"}
              </StyledSyncSettingsTypography>
              {subjectType.type === SubjectTypeType.User ? (
                <Typography>Determined by Subject Type</Typography>
              ) : (
                <>
                  <AvniSwitch
                    switchFirst
                    checked
                    disabled
                    name="Sync by location"
                    toolTipKey={"APP_DESIGNER_SUBJECT_TYPE_SYC_BY_LOCATION"}
                  />
                  {syncByLocationTurningOn && (
                    <Typography variant="body2" color="warning.main">
                      {syncByLocationTurningOnMessage}
                    </Typography>
                  )}
                  <AvniSwitch
                    switchFirst
                    checked={!!subjectType.directlyAssignable}
                    onChange={(event) =>
                      changeSyncAttribute(
                        "directlyAssignable",
                        event.target.checked,
                      )
                    }
                    name="Sync by direct assignment"
                    toolTipKey={
                      "APP_DESIGNER_SUBJECT_TYPE_SYNC_BY_DIRECT_ASSIGNMENT"
                    }
                  />
                  <OptionSelect
                    label={"Sync Registration Concept 1"}
                    options={syncAttributes}
                    value={subjectType.syncRegistrationConcept1}
                    onChange={(value) =>
                      onSyncConceptChange("syncRegistrationConcept1", value)
                    }
                  />
                  <OptionSelect
                    label={"Sync Registration Concept 2"}
                    options={syncAttributes}
                    value={subjectType.syncRegistrationConcept2}
                    onChange={(value) =>
                      onSyncConceptChange("syncRegistrationConcept2", value)
                    }
                  />
                </>
              )}
            </StyledSyncSettingsBox>
            <AttendanceSettings subjectType={subjectType} dispatch={dispatch} />
          </StyledSettingsContainer>
        </CustomAccordionDetails>
      </CustomAccordion>
    </StyledBox>
  );
};
