import { useCallback, useEffect, useMemo, useState } from "react";
import { sortBy } from "lodash";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  FormGroup,
  TextField,
  Typography,
} from "@mui/material";
import { ExpandMore } from "@mui/icons-material";
import NativeSelectField from "../../common/components/NativeSelectField";
import ExpandCollapseAll from "../../common/components/ExpandCollapseAll";
import { default as UUID } from "uuid";
import PurposeRow, { ProblemLines } from "./PurposeRow";
import RecipientRow from "./RecipientRow";
import { choicesFor, labelOf, listOf, shownLabel } from "./noticeOptions";
import NoticeWillSay from "./NoticeWillSay";
import {
  alwaysOnChannels,
  noticeValues,
  publishedSentences,
  withAlwaysOn,
  withdrawalSentence,
} from "./noticePreview";
import { purposeTitle } from "./publishChecks";

const LISTS = [
  "recipientTypes",
  "retentionTriggers",
  "retentionUnits",
  "withdrawalChannels",
  "withdrawalEffects",
];
const EMPTY = [];

// Where a notice-level problem from a refused save is shown, by the field the server names.
const NOTICE_FIELD_PLACES = {
  retentionCount: "retention",
  retentionUnit: "retention",
  retentionTrigger: "retention",
  withdrawalChannels: "withdrawalChannels",
  withdrawalEffect: "withdrawalEffect",
  replyDays: "replyDays",
};

// Problems by the purpose or recipient they name; notice-level ones by the place they are shown, and any naming an
// item not on the screen with the notice-level ones under "other", so none is lost.
const placeProblems = (problems, notice) => {
  const byElement = {};
  const byPlace = {};
  const onScreen = new Set(
    [...(notice.purposes || []), ...(notice.recipients || [])].map(
      (element) => element.uuid,
    ),
  );
  (problems || []).forEach((problem) => {
    if (problem.elementUuid && onScreen.has(problem.elementUuid)) {
      (byElement[problem.elementUuid] =
        byElement[problem.elementUuid] || []).push(problem);
      return;
    }
    const place =
      (problem.elementType === "notice" &&
        NOTICE_FIELD_PLACES[problem.field]) ||
      "other";
    (byPlace[place] = byPlace[place] || []).push(problem);
  });
  return { byElement, byPlace };
};

const NoticeProblems = ({ place, placed }) => (
  <Box data-notice-field={place}>
    <ProblemLines problems={placed.byPlace[place]} />
  </Box>
);

const validRetention = (text) => /^[1-9][0-9]*$/.test(text);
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
  conditionCodes: [],
  collectionMethodCodes: [],
  internalTagCodes: [],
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
  <NativeSelectField
    label={label}
    value={value || ""}
    disabled={readOnly}
    onChange={(e) => onChange(e.target.value || null)}
    slotProps={{ htmlInput: { "aria-label": ariaLabel } }}
    sx={{ minWidth: 240 }}
  >
    <option value="">{prompt}</option>
    {choicesFor(list, value).map((option) => (
      <option key={option.code} value={option.code}>
        {option.label}
      </option>
    ))}
  </NativeSelectField>
);

// One part of the notice, under a heading that opens and closes it. Every part starts closed, opens with Expand all,
// and opens by itself when a save names a problem inside it.
const NoticeSection = ({
  name,
  title,
  summary,
  hasProblems,
  expandSignal,
  children,
}) => {
  const [open, setOpen] = useState(!!hasProblems);
  useEffect(() => {
    if (hasProblems) setOpen(true);
  }, [hasProblems]);
  useEffect(() => {
    if (expandSignal) setOpen(expandSignal.open);
  }, [expandSignal]);
  return (
    <Accordion
      expanded={open}
      onChange={(event, next) => setOpen(next)}
      disableGutters
      elevation={0}
      sx={{
        mb: 2,
        border: 1,
        borderColor: "divider",
        borderRadius: 1,
        "&:before": { display: "none" },
      }}
      data-section={name}
    >
      <AccordionSummary
        expandIcon={<ExpandMore />}
        sx={{ backgroundColor: "grey.50", borderRadius: 1 }}
      >
        <Typography variant="h6" component="span" sx={{ mr: 2 }}>
          {title}
        </Typography>
        {summary && (
          <Typography
            component="span"
            color="text.secondary"
            sx={{ alignSelf: "center" }}
          >
            {summary}
          </Typography>
        )}
      </AccordionSummary>
      <AccordionDetails>{children}</AccordionDetails>
    </Accordion>
  );
};

const howMany = (count, one, many) => `${count} ${count === 1 ? one : many}`;

// The Notice tab: purposes, recipients, retention, withdrawal and reply days, every option from Avni's lists in
// English. onChange takes an updater of the whole notice, so the page always holds the whole notice to save.
const NoticeTab = ({
  notice,
  options,
  offered,
  orgDataItems,
  contact,
  liveNotice,
  readOnly,
  problems = EMPTY,
  onChange,
}) => {
  // What was typed in "Keep for" when it is not a whole number of 1 or more; the notice holds no count then.
  const [badRetention, setBadRetention] = useState();
  // Set by Expand all and Collapse all; each section and item follows it when it changes.
  const [expandSignal, setExpandSignal] = useState();
  const lists = useMemo(
    () =>
      Object.fromEntries(LISTS.map((name) => [name, listOf(options, name)])),
    [options],
  );
  const alwaysOn = useMemo(() => alwaysOnChannels(options), [options]);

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
  // The picker options depend only on each purpose's uuid and name; typing in any other field leaves them alone,
  // so the recipient rows, which are memoised on them, do not re-render.
  const purposeKey = JSON.stringify(
    purposes.map((purpose) => [purpose.uuid, purpose.name]),
  );
  const purposeOptions = useMemo(
    () =>
      JSON.parse(purposeKey).map(([uuid, name], index) => ({
        label: purposeTitle({ name }, index).replace(/^Purpose "(.*)"$/, "$1"),
        value: { uuid },
      })),
    [purposeKey],
  );
  const placed = useMemo(
    () => placeProblems(problems, notice || {}),
    [problems, notice],
  );
  const {
    withdrawalChannels: channelCodes,
    withdrawalEffect,
    retentionCount,
    replyDays,
  } = notice || {};
  // What fills the blanks in the notice's sentences. It depends on no purpose, so typing in one leaves the others
  // alone.
  const values = useMemo(
    () =>
      noticeValues(
        {
          withdrawalChannels: channelCodes,
          withdrawalEffect,
          retentionCount,
          replyDays,
        },
        options,
        contact,
      ),
    [
      channelCodes,
      withdrawalEffect,
      retentionCount,
      replyDays,
      options,
      contact,
    ],
  );
  // A published version shows the text stored when it was published; only a draft's is worked out here.
  const isPublished = !!notice && notice.status !== "draft";
  const published = useMemo(
    () => (isPublished ? publishedSentences(notice, liveNotice) : undefined),
    [isPublished, notice, liveNotice],
  );
  if (!notice || !options) return null;

  const channelSentences = isPublished
    ? published && published.channels
    : [withdrawalSentence(options, values)];
  const chosenChannels = withAlwaysOn(options, notice.withdrawalChannels);
  // The one that is always on comes first, as it does in the notice.
  const channels = sortBy(
    lists.withdrawalChannels.filter(
      (channel) => !channel.retired || chosenChannels.includes(channel.code),
    ),
    (channel) => (alwaysOn.includes(channel.code) ? 0 : 1),
  );
  const toggleChannel = (code, on) =>
    setField({
      withdrawalChannels: [
        ...chosenChannels.filter((chosen) => chosen !== code),
        ...(on ? [code] : []),
      ],
    });

  const retentionSummary =
    notice.retentionCount != null && notice.retentionUnit
      ? `${notice.retentionCount} ${labelOf(lists.retentionUnits, notice.retentionUnit)}`
      : "Not set yet";
  const withdrawalSummary = howMany(
    channels.filter((channel) => chosenChannels.includes(channel.code)).length,
    "way",
    "ways",
  );

  return (
    <Box>
      <NoticeProblems place="other" placed={placed} />
      <ExpandCollapseAll
        onExpand={() => setExpandSignal({ open: true })}
        onCollapse={() => setExpandSignal({ open: false })}
      />
      <NoticeSection
        name="purposes"
        title="Purposes"
        summary={howMany(purposes.length, "purpose", "purposes")}
        hasProblems={purposes.some((purpose) => placed.byElement[purpose.uuid])}
        expandSignal={expandSignal}
      >
        {purposes.map((purpose, index) => (
          <PurposeRow
            key={purpose.uuid}
            purpose={purpose}
            index={index}
            options={options}
            values={values}
            isPublished={isPublished}
            published={published && published.purposes[purpose.uuid]}
            offered={offered}
            orgDataItems={orgDataItems}
            readOnly={readOnly}
            problems={placed.byElement[purpose.uuid] || EMPTY}
            onChange={changePurpose}
            onRemove={removePurpose}
            expandSignal={expandSignal}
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
        >
          Add purpose
        </Button>
      </NoticeSection>

      <NoticeSection
        name="recipients"
        title="Recipients"
        summary={howMany(recipients.length, "recipient", "recipients")}
        hasProblems={recipients.some(
          (recipient) => placed.byElement[recipient.uuid],
        )}
        expandSignal={expandSignal}
      >
        {recipients.map((recipient, index) => (
          <RecipientRow
            key={recipient.uuid}
            recipient={recipient}
            index={index}
            recipientTypes={lists.recipientTypes}
            purposeOptions={purposeOptions}
            readOnly={readOnly}
            problems={placed.byElement[recipient.uuid] || EMPTY}
            onChange={changeRecipient}
            onRemove={removeRecipient}
            expandSignal={expandSignal}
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
        >
          Add recipient
        </Button>
      </NoticeSection>

      <NoticeSection
        name="retention"
        title="Retention"
        summary={retentionSummary}
        hasProblems={!!placed.byPlace.retention}
        expandSignal={expandSignal}
      >
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mb: 1 }}>
          <TextField
            label="Keep for"
            type="number"
            value={
              badRetention !== undefined
                ? badRetention
                : notice.retentionCount == null
                  ? ""
                  : notice.retentionCount
            }
            disabled={readOnly}
            error={badRetention !== undefined}
            helperText={
              badRetention !== undefined
                ? "Keep for must be a whole number of 1 or more"
                : undefined
            }
            onChange={(e) => {
              const text = e.target.value;
              const bad = text !== "" && !validRetention(text);
              setBadRetention(bad ? text : undefined);
              setField({
                retentionCount: bad ? null : wholeNumberOrNull(text),
              });
            }}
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

        <NoticeProblems place="retention" placed={placed} />
      </NoticeSection>

      <NoticeSection
        name="withdrawal"
        title="Withdrawal"
        summary={withdrawalSummary}
        hasProblems={
          !!(
            placed.byPlace.withdrawalChannels ||
            placed.byPlace.withdrawalEffect ||
            placed.byPlace.replyDays
          )
        }
        expandSignal={expandSignal}
      >
        <Typography component="h3" sx={{ fontWeight: 500 }}>
          Contact channels
        </Typography>
        <Typography variant="body2" color="text.secondary">
          How people can withdraw consent or use their other rights. At least
          the field worker is always offered.
        </Typography>
        <FormGroup row>
          {channels.map((channel) => {
            const locked = alwaysOn.includes(channel.code);
            return (
              <FormControlLabel
                key={channel.code}
                label={`${shownLabel(lists.withdrawalChannels, channel)}${locked ? " (always on)" : ""}`}
                control={
                  <Checkbox
                    checked={chosenChannels.includes(channel.code)}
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
        <NoticeProblems place="withdrawalChannels" placed={placed} />
        <NoticeWillSay
          about="channels"
          highlight="channels"
          published={isPublished}
          sentences={channelSentences}
        />
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mt: 3, mb: 1 }}>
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
              htmlInput: {
                "aria-label": "Reply days",
                min: 1,
                max: 90,
                step: 1,
              },
            }}
          />
        </Box>
        <NoticeProblems place="withdrawalEffect" placed={placed} />
        <NoticeProblems place="replyDays" placed={placed} />
      </NoticeSection>
    </Box>
  );
};

export default NoticeTab;
