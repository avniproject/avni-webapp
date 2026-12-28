import { memo } from "react";
import { Alert, Box, Link, TextField, Typography } from "@mui/material";
import NativeSelectField from "../../common/components/NativeSelectField";
import CollapsibleItem from "./CollapsibleItem";
import { MultipleEntitySelect } from "../../common/components/MultipleEntitySelect";
import NoticeWillSay from "./NoticeWillSay";
import {
  categoryUsesConditions,
  conditionsSentence,
  methodSentence,
  textOf,
} from "./noticePreview";
import {
  choicesFor,
  codeOptions,
  entityOptions,
  groupedCodeOptions,
  labelOf,
  listOf,
  pickedUuids,
  selected,
} from "./noticeOptions";
import { linkKey } from "./linkOptions";
import { NO_LONGER_AVAILABLE } from "../../formDesigner/common/FormMappingNarrowing";

export const DETAIL_LIMIT = 160;

const linkChoices = (offered, links) => {
  const choices = offered.all.map((target) => ({
    label: target.name,
    value: { uuid: target.uuid, name: target.name, link: target.link },
  }));
  (links || [])
    .filter(
      (link) => !offered.all.some((target) => target.uuid === linkKey(link)),
    )
    .forEach((link) =>
      choices.push({
        label: NO_LONGER_AVAILABLE,
        value: { uuid: linkKey(link), name: NO_LONGER_AVAILABLE, link },
      }),
    );
  return choices;
};

export const ProblemLines = ({ problems }) =>
  (problems || []).map((problem, index) => (
    <Typography
      key={index}
      color="error"
      variant="body2"
      data-problem-field={problem.field || ""}
    >
      {problem.message}
    </Typography>
  ));

const counted = (count, one, many) => `${count} ${count === 1 ? one : many}`;

const UNUSED_CONDITIONS =
  "This category's sentence doesn't use conditions or topics, so the notice won't show these. Remove them, or choose another category.";

// The line shown for a purpose while it is closed: its category and how much it covers. Conditions are counted where
// the page offers them.
export const purposeSummary = (purpose, options, offersConditions) => {
  const parts = [];
  if (purpose.categoryCode)
    parts.push(labelOf(listOf(options, "categories"), purpose.categoryCode));
  parts.push(counted((purpose.links || []).length, "form", "forms"));
  parts.push(
    counted(
      (purpose.dataItemCodes || []).length +
        (purpose.orgDataItemUuids || []).length,
      "data item",
      "data items",
    ),
  );
  if (offersConditions)
    parts.push(
      counted((purpose.conditionCodes || []).length, "condition", "conditions"),
    );
  parts.push(
    counted((purpose.collectionMethodCodes || []).length, "method", "methods"),
  );
  parts.push(
    counted(
      (purpose.internalTagCodes || []).length,
      "internal tag",
      "internal tags",
    ),
  );
  return parts.join(" · ");
};

// One purpose. Memoised, with stable callbacks from the tab, so typing in one purpose does not re-render the others.
const PurposeRow = memo(
  ({
    purpose,
    index,
    options,
    values,
    isPublished,
    published,
    offered,
    orgDataItems,
    readOnly,
    problems,
    onChange,
    onRemove,
    expandSignal,
  }) => {
    const n = index + 1;
    const change = (patch) => onChange(purpose.uuid, patch);
    const detail = purpose.detail || "";
    const dataItems = listOf(options, "dataItems");
    const categories = listOf(options, "categories");
    const conditionCodes = purpose.conditionCodes || [];
    const methodCodes = purpose.collectionMethodCodes || [];
    const usesConditions = categoryUsesConditions(
      options,
      purpose.categoryCode,
    );
    // Conditions picked before the category changed stay on the screen, so none is dropped without being seen.
    const offersConditions = usesConditions || conditionCodes.length > 0;
    const sentenceOf = (code) =>
      methodSentence(code, purpose, options, orgDataItems, values);
    // A published version's sentences are the stored ones, or none; they are never worked out again.
    const sentences = isPublished
      ? published || {}
      : {
          conditions: [
            conditionsSentence(purpose, options, orgDataItems, values),
          ],
          methods: methodCodes.map(sentenceOf),
        };
    return (
      <CollapsibleItem
        dataAttribute={{ "data-purpose": purpose.uuid }}
        title={`Purpose ${n}: ${purpose.name || "No name yet"}`}
        summary={purposeSummary(purpose, options, offersConditions)}
        startsOpen={!purpose.name}
        expandSignal={expandSignal}
        hasProblems={(problems || []).length > 0}
        removeLabel={`Remove purpose ${n}`}
        readOnly={readOnly}
        onRemove={() => onRemove(purpose.uuid)}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
            gap: 2,
            mb: 1,
          }}
        >
          <TextField
            label="Name"
            value={purpose.name || ""}
            disabled={readOnly}
            onChange={(e) => change({ name: e.target.value })}
            slotProps={{ htmlInput: { "aria-label": `Purpose ${n} name` } }}
            fullWidth
          />
          <NativeSelectField
            label="Category"
            value={purpose.categoryCode || ""}
            disabled={readOnly}
            onChange={(e) => change({ categoryCode: e.target.value || null })}
            slotProps={{
              htmlInput: { "aria-label": `Purpose ${n} category` },
            }}
            fullWidth
          >
            <option value="">Choose a category</option>
            {choicesFor(categories, purpose.categoryCode).map((option) => (
              <option key={option.code} value={option.code}>
                {option.label}
              </option>
            ))}
          </NativeSelectField>
        </Box>
        {offersConditions && (
          <>
            <MultipleEntitySelect
              name="Conditions and topics"
              helpText="Fills the blank in this category's sentence. Hidden when the category has no blank."
              ariaLabel={`Purpose ${n} conditions`}
              width="100%"
              selectedEntities={selected(conditionCodes)}
              options={codeOptions(
                listOf(options, "conditions"),
                conditionCodes,
              )}
              keepPickedOrder
              isDisabled={readOnly}
              onChange={(picked) =>
                change({ conditionCodes: pickedUuids(picked) })
              }
            />
            {!usesConditions && (
              <Alert severity="warning" sx={{ mt: 1 }}>
                {UNUSED_CONDITIONS}
              </Alert>
            )}
            {usesConditions && (
              <NoticeWillSay
                about="conditions"
                highlight="conditions"
                published={isPublished}
                sentences={sentences.conditions}
              />
            )}
          </>
        )}
        <MultipleEntitySelect
          name="Collection and communication methods"
          helpText="Each one adds a sentence to the notice."
          ariaLabel={`Purpose ${n} methods`}
          width="100%"
          selectedEntities={selected(methodCodes)}
          options={groupedCodeOptions(
            listOf(options, "collectionMethods"),
            methodCodes,
            (code) => textOf(sentenceOf(code)),
          )}
          keepPickedOrder
          isDisabled={readOnly}
          onChange={(picked) =>
            change({ collectionMethodCodes: pickedUuids(picked) })
          }
        />
        <NoticeWillSay
          about="methods"
          published={isPublished}
          sentences={sentences.methods}
        />
        <MultipleEntitySelect
          name="Internal tags"
          helpText="For your records only. Not shown in the notice."
          ariaLabel={`Purpose ${n} internal tags`}
          width="100%"
          selectedEntities={selected(purpose.internalTagCodes)}
          options={groupedCodeOptions(
            listOf(options, "internalTags"),
            purpose.internalTagCodes,
          )}
          isDisabled={readOnly}
          onChange={(picked) =>
            change({ internalTagCodes: pickedUuids(picked) })
          }
        />
        <MultipleEntitySelect
          name="Applicable forms"
          ariaLabel={`Purpose ${n} forms`}
          width="100%"
          selectedEntities={(purpose.links || []).map((link) => ({
            uuid: linkKey(link),
          }))}
          options={linkChoices(offered, purpose.links)}
          isDisabled={readOnly}
          onChange={(picked) =>
            change({ links: picked.map((option) => option.value.link) })
          }
        />
        <MultipleEntitySelect
          name="Avni's data items"
          ariaLabel={`Purpose ${n} Avni data items`}
          width="100%"
          selectedEntities={selected(purpose.dataItemCodes)}
          helpText='Listed in the notice after "Information:".'
          options={groupedCodeOptions(dataItems, purpose.dataItemCodes)}
          keepPickedOrder
          isDisabled={readOnly}
          onChange={(picked) => change({ dataItemCodes: pickedUuids(picked) })}
        />
        <MultipleEntitySelect
          name="This organisation's data items"
          ariaLabel={`Purpose ${n} organisation data items`}
          width="100%"
          selectedEntities={selected(purpose.orgDataItemUuids)}
          options={entityOptions(orgDataItems, purpose.orgDataItemUuids)}
          keepPickedOrder
          isDisabled={readOnly}
          onChange={(picked) =>
            change({ orgDataItemUuids: pickedUuids(picked) })
          }
        />
        {(orgDataItems || []).length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            No data items of this organisation yet. Add them in{" "}
            <Link href="#/appdesigner/personalDataItem">
              Personal Data Items
            </Link>
            .
          </Typography>
        )}
        <TextField
          label="Detail"
          fullWidth
          multiline
          value={detail}
          disabled={readOnly}
          onChange={(e) =>
            change({
              detail:
                e.target.value === ""
                  ? null
                  : e.target.value.slice(0, DETAIL_LIMIT),
            })
          }
          helperText={`${detail.length}/${DETAIL_LIMIT}`}
          slotProps={{
            htmlInput: {
              "aria-label": `Purpose ${n} detail`,
              maxLength: DETAIL_LIMIT,
            },
          }}
          sx={{ mt: 2 }}
        />
        <ProblemLines problems={problems} />
      </CollapsibleItem>
    );
  },
);

export default PurposeRow;
