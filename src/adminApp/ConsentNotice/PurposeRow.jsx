import { memo } from "react";
import { Box, IconButton, Paper, TextField, Typography } from "@mui/material";
import { Delete } from "@mui/icons-material";
import { MultipleEntitySelect } from "../../common/components/MultipleEntitySelect";
import {
  choicesFor,
  codeOptions,
  entityOptions,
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
  }) => {
    const n = index + 1;
    const change = (patch) => onChange(purpose.uuid, patch);
    const detail = purpose.detail || "";
    return (
      <Paper
        variant="outlined"
        sx={{ p: 2, mb: 2 }}
        data-purpose={purpose.uuid}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 2,
            flexWrap: "wrap",
          }}
        >
          <TextField
            label="Name"
            value={purpose.name || ""}
            disabled={readOnly}
            onChange={(e) => change({ name: e.target.value })}
            slotProps={{ htmlInput: { "aria-label": `Purpose ${n} name` } }}
            sx={{ minWidth: 300 }}
          />
          <TextField
            select
            label="Category"
            value={purpose.categoryCode || ""}
            disabled={readOnly}
            onChange={(e) => change({ categoryCode: e.target.value || null })}
            slotProps={{
              select: { native: true },
              htmlInput: { "aria-label": `Purpose ${n} category` },
            }}
            sx={{ minWidth: 260 }}
          >
            <option value="">Choose a category</option>
            {choicesFor(lists.categories, purpose.categoryCode).map(
              (option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ),
            )}
          </TextField>
          <IconButton
            aria-label={`Remove purpose ${n}`}
            disabled={readOnly}
            onClick={() => onRemove(purpose.uuid)}
          >
            <Delete />
          </IconButton>
        </Box>
        <MultipleEntitySelect
          name="Forms it covers"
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
      </Paper>
    );
  },
);

export default PurposeRow;
