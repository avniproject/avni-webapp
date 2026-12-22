import { useCallback, useMemo } from "react";
import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  FormGroup,
  TextField,
  Typography,
} from "@mui/material";
import { default as UUID } from "uuid";
import PurposeRow from "./PurposeRow";
import RecipientRow from "./RecipientRow";
import { choicesFor, listOf, shownLabel } from "./noticeOptions";
import { purposeTitle } from "./publishChecks";

const LISTS = [
  "categories",
  "tags",
  "dataItems",
  "recipientTypes",
  "retentionTriggers",
  "retentionUnits",
  "withdrawalChannels",
  "withdrawalEffects",
];
const EMPTY = [];

const wholeNumberOrNull = (text) => (text === "" ? null : Number(text));
const replyDaysOutOfRange = (days) =>
  days != null && (!Number.isInteger(days) || days < 1 || days > 90);

const newPurpose = (displayOrder) => ({
  uuid: UUID.v4(),
  name: "",
  categoryCode: null,
  detail: null,
  displayOrder,
  dataItemCodes: [],
  orgDataItemUuids: [],
  tagCodes: [],
  links: [],
});
const newRecipient = () => ({
  uuid: UUID.v4(),
  typeCode: null,
  names: "",
  purposeUuids: [],
});

const SingleChoice = ({
  label,
  ariaLabel,
  prompt,
  list,
  value,
  readOnly,
  onChange,
}) => (
  <TextField
    select
    label={label}
    value={value || ""}
    disabled={readOnly}
    onChange={(e) => onChange(e.target.value || null)}
    slotProps={{
      select: { native: true },
      htmlInput: { "aria-label": ariaLabel },
    }}
    sx={{ minWidth: 240, mr: 2 }}
  >
    <option value="">{prompt}</option>
    {choicesFor(list, value).map((option) => (
      <option key={option.code} value={option.code}>
        {option.label}
      </option>
    ))}
  </TextField>
);

// The Notice tab: purposes, recipients, retention, withdrawal and reply days, every option from Avni's lists in
// English. onChange takes an updater of the whole notice, so the page always holds the whole notice to save.
const NoticeTab = ({
  notice,
  options,
  offered,
  orgDataItems,
  readOnly,
  onChange,
}) => {
  const lists = useMemo(
    () =>
      Object.fromEntries(LISTS.map((name) => [name, listOf(options, name)])),
    [options],
  );
  const alwaysOn = useMemo(
    () =>
      lists.withdrawalChannels
        .filter((channel) => channel.alwaysOn === true)
        .map((channel) => channel.code),
    [lists],
  );

  const setField = useCallback(
    (patch) => onChange((prev) => ({ ...prev, ...patch })),
    [onChange],
  );
  const changePurpose = useCallback(
    (uuid, patch) =>
      onChange((prev) => ({
        ...prev,
        purposes: prev.purposes.map((purpose) =>
          purpose.uuid === uuid ? { ...purpose, ...patch } : purpose,
        ),
      })),
    [onChange],
  );
  const removePurpose = useCallback(
    (uuid) =>
      onChange((prev) => ({
        ...prev,
        purposes: prev.purposes
          .filter((purpose) => purpose.uuid !== uuid)
          .map((purpose, index) => ({ ...purpose, displayOrder: index })),
        recipients: (prev.recipients || []).map((recipient) => ({
          ...recipient,
          purposeUuids: (recipient.purposeUuids || []).filter(
            (purposeUuid) => purposeUuid !== uuid,
          ),
        })),
      })),
    [onChange],
  );
  const changeRecipient = useCallback(
    (uuid, patch) =>
      onChange((prev) => ({
        ...prev,
        recipients: prev.recipients.map((recipient) =>
          recipient.uuid === uuid ? { ...recipient, ...patch } : recipient,
        ),
      })),
    [onChange],
  );
  const removeRecipient = useCallback(
    (uuid) =>
      onChange((prev) => ({
        ...prev,
        recipients: prev.recipients.filter(
          (recipient) => recipient.uuid !== uuid,
        ),
      })),
    [onChange],
  );

  const purposes = (notice && notice.purposes) || EMPTY;
  const recipients = (notice && notice.recipients) || EMPTY;
  const purposeOptions = useMemo(
    () =>
      purposes.map((purpose, index) => ({
        label: purposeTitle(purpose, index).replace(/^Purpose "(.*)"$/, "$1"),
        value: { uuid: purpose.uuid },
      })),
    [purposes],
  );
  if (!notice || !options) return null;

  const chosenChannels = notice.withdrawalChannels || [];
  const channels = lists.withdrawalChannels.filter(
    (channel) => !channel.retired || chosenChannels.includes(channel.code),
  );
  const toggleChannel = (code, on) =>
    setField({
      withdrawalChannels: [
        ...new Set([
          ...alwaysOn,
          ...chosenChannels.filter((chosen) => chosen !== code),
          ...(on ? [code] : []),
        ]),
      ],
    });

  return (
    <Box>
      <Typography variant="h6">Purposes</Typography>
      {purposes.map((purpose, index) => (
        <PurposeRow
          key={purpose.uuid}
          purpose={purpose}
          index={index}
          lists={lists}
          offered={offered}
          orgDataItems={orgDataItems}
          readOnly={readOnly}
          problems={EMPTY}
          onChange={changePurpose}
          onRemove={removePurpose}
        />
      ))}
      <Button
        disabled={readOnly}
        onClick={() =>
          onChange((prev) => ({
            ...prev,
            purposes: [
              ...(prev.purposes || []),
              newPurpose((prev.purposes || []).length),
            ],
          }))
        }
        sx={{ mb: 3 }}
      >
        Add purpose
      </Button>

      <Typography variant="h6">Who receives the information</Typography>
      {recipients.map((recipient, index) => (
        <RecipientRow
          key={recipient.uuid}
          recipient={recipient}
          index={index}
          recipientTypes={lists.recipientTypes}
          purposeOptions={purposeOptions}
          readOnly={readOnly}
          problems={EMPTY}
          onChange={changeRecipient}
          onRemove={removeRecipient}
        />
      ))}
      <Button
        disabled={readOnly}
        onClick={() =>
          onChange((prev) => ({
            ...prev,
            recipients: [...(prev.recipients || []), newRecipient()],
          }))
        }
        sx={{ mb: 3 }}
      >
        Add recipient
      </Button>

      <Typography variant="h6">How long information is kept</Typography>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mb: 3 }}>
        <TextField
          label="Keep for"
          type="number"
          value={notice.retentionCount == null ? "" : notice.retentionCount}
          disabled={readOnly}
          onChange={(e) =>
            setField({ retentionCount: wholeNumberOrNull(e.target.value) })
          }
          slotProps={{
            htmlInput: { "aria-label": "Keep for", min: 1, step: 1 },
          }}
        />
        <SingleChoice
          label="Unit"
          ariaLabel="Unit"
          prompt="Choose a unit"
          list={lists.retentionUnits}
          value={notice.retentionUnit}
          readOnly={readOnly}
          onChange={(code) => setField({ retentionUnit: code })}
        />
        <SingleChoice
          label="Counted from"
          ariaLabel="Counted from"
          prompt="Choose when it starts"
          list={lists.retentionTriggers}
          value={notice.retentionTrigger}
          readOnly={readOnly}
          onChange={(code) => setField({ retentionTrigger: code })}
        />
      </Box>

      <Typography variant="h6">How someone can withdraw</Typography>
      <FormGroup sx={{ mb: 2 }}>
        {channels.map((channel) => {
          const locked = alwaysOn.includes(channel.code);
          return (
            <FormControlLabel
              key={channel.code}
              label={shownLabel(lists.withdrawalChannels, channel)}
              control={
                <Checkbox
                  checked={locked || chosenChannels.includes(channel.code)}
                  disabled={readOnly || locked}
                  onChange={(e) =>
                    !locked && toggleChannel(channel.code, e.target.checked)
                  }
                  slotProps={{
                    input: { "aria-label": channel.label || channel.code },
                  }}
                />
              }
            />
          );
        })}
      </FormGroup>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mb: 3 }}>
        <SingleChoice
          label="When someone withdraws"
          ariaLabel="Withdrawal effect"
          prompt="Choose what happens"
          list={lists.withdrawalEffects}
          value={notice.withdrawalEffect}
          readOnly={readOnly}
          onChange={(code) => setField({ withdrawalEffect: code })}
        />
        <TextField
          label="Days to reply"
          type="number"
          value={notice.replyDays == null ? "" : notice.replyDays}
          disabled={readOnly}
          error={replyDaysOutOfRange(notice.replyDays)}
          helperText={
            replyDaysOutOfRange(notice.replyDays)
              ? "Reply days must be from 1 to 90"
              : " "
          }
          onChange={(e) =>
            setField({ replyDays: wholeNumberOrNull(e.target.value) })
          }
          slotProps={{
            htmlInput: { "aria-label": "Reply days", min: 1, max: 90, step: 1 },
          }}
        />
      </Box>
    </Box>
  );
};

export default NoticeTab;
