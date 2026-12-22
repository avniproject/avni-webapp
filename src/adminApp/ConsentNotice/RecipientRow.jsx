import { memo } from "react";
import { Box, IconButton, Paper, TextField } from "@mui/material";
import { Delete } from "@mui/icons-material";
import { MultipleEntitySelect } from "../../common/components/MultipleEntitySelect";
import { choicesFor, pickedUuids, selected } from "./noticeOptions";
import { ProblemLines } from "./PurposeRow";

// One recipient: who receives the information, by type and name, and for which purposes.
const RecipientRow = memo(
  ({
    recipient,
    index,
    recipientTypes,
    purposeOptions,
    readOnly,
    problems,
    onChange,
    onRemove,
  }) => {
    const n = index + 1;
    const change = (patch) => onChange(recipient.uuid, patch);
    return (
      <Paper
        variant="outlined"
        sx={{ p: 2, mb: 2 }}
        data-recipient={recipient.uuid}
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
            select
            label="Type"
            value={recipient.typeCode || ""}
            disabled={readOnly}
            onChange={(e) => change({ typeCode: e.target.value || null })}
            slotProps={{
              select: { native: true },
              htmlInput: { "aria-label": `Recipient ${n} type` },
            }}
            sx={{ minWidth: 260 }}
          >
            <option value="">Choose a type</option>
            {choicesFor(recipientTypes, recipient.typeCode).map((option) => (
              <option key={option.code} value={option.code}>
                {option.label}
              </option>
            ))}
          </TextField>
          <TextField
            label="Names"
            value={recipient.names || ""}
            disabled={readOnly}
            onChange={(e) => change({ names: e.target.value })}
            slotProps={{ htmlInput: { "aria-label": `Recipient ${n} names` } }}
            sx={{ minWidth: 300 }}
          />
          <IconButton
            aria-label={`Remove recipient ${n}`}
            disabled={readOnly}
            onClick={() => onRemove(recipient.uuid)}
          >
            <Delete />
          </IconButton>
        </Box>
        <MultipleEntitySelect
          name="For the purposes"
          ariaLabel={`Recipient ${n} purposes`}
          width="100%"
          selectedEntities={selected(recipient.purposeUuids)}
          options={purposeOptions}
          isDisabled={readOnly}
          onChange={(picked) => change({ purposeUuids: pickedUuids(picked) })}
        />
        <ProblemLines problems={problems} />
      </Paper>
    );
  },
);

export default RecipientRow;
