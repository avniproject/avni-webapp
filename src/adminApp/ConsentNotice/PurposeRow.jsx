import { memo } from "react";
import { Box, Link, TextField, Typography } from "@mui/material";
import NativeSelectField from "../../common/components/NativeSelectField";
import CollapsibleItem from "./CollapsibleItem";
import { MultipleEntitySelect } from "../../common/components/MultipleEntitySelect";
import {
  choicesFor,
  codeOptions,
  entityOptions,
  labelOf,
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

// The line shown for a purpose while it is closed: its category and how much it covers.
export const purposeSummary = (purpose, categories) => {
  const parts = [];
  if (purpose.categoryCode)
    parts.push(labelOf(categories, purpose.categoryCode));
  parts.push(counted((purpose.links || []).length, "form", "forms"));
  parts.push(
    counted(
      (purpose.dataItemCodes || []).length +
        (purpose.orgDataItemUuids || []).length,
      "data item",
      "data items",
    ),
  );
  parts.push(counted((purpose.tagCodes || []).length, "tag", "tags"));
  return parts.join(" · ");
};

// One purpose. Memoised, with stable callbacks from the tab, so typing in one purpose does not re-render the others.
const PurposeRow = memo(
  ({
    purpose,
    index,
    lists,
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
    return (
      <CollapsibleItem
        dataAttribute={{ "data-purpose": purpose.uuid }}
        title={`Purpose ${n}: ${purpose.name || "No name yet"}`}
        summary={purposeSummary(purpose, lists.categories)}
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
            {choicesFor(lists.categories, purpose.categoryCode).map(
              (option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ),
            )}
          </NativeSelectField>
        </Box>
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
          options={codeOptions(lists.dataItems, purpose.dataItemCodes)}
          isDisabled={readOnly}
          onChange={(picked) => change({ dataItemCodes: pickedUuids(picked) })}
        />
        <MultipleEntitySelect
          name="This organisation's data items"
          ariaLabel={`Purpose ${n} organisation data items`}
          width="100%"
          selectedEntities={selected(purpose.orgDataItemUuids)}
          options={entityOptions(orgDataItems, purpose.orgDataItemUuids)}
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
        <MultipleEntitySelect
          name="Tags"
          ariaLabel={`Purpose ${n} tags`}
          width="100%"
          selectedEntities={selected(purpose.tagCodes)}
          options={codeOptions(lists.tags, purpose.tagCodes)}
          isDisabled={readOnly}
          onChange={(picked) => change({ tagCodes: pickedUuids(picked) })}
        />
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
