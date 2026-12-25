import { memo } from "react";
import { Box, TextField } from "@mui/material";
import NativeSelectField from "../../common/components/NativeSelectField";
import CollapsibleItem from "./CollapsibleItem";
import { MultipleEntitySelect } from "../../common/components/MultipleEntitySelect";
import { choicesFor, labelOf, pickedUuids, selected } from "./noticeOptions";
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
    expandSignal,
  }) => {
    const n = index + 1;
    const change = (patch) => onChange(recipient.uuid, patch);
    return (
      <CollapsibleItem
        dataAttribute={{ "data-recipient": recipient.uuid }}
        title={`Recipient ${n}: ${
          recipient.typeCode
            ? labelOf(recipientTypes, recipient.typeCode)
            : "No type yet"
        }`}
        summary={[
          recipient.names,
          (recipient.purposeUuids || []).length === 1
            ? "1 purpose"
            : `${(recipient.purposeUuids || []).length} purposes`,
        ]
          .filter(Boolean)
          .join(" · ")}
        startsOpen={!recipient.typeCode}
        expandSignal={expandSignal}
        hasProblems={(problems || []).length > 0}
        removeLabel={`Remove recipient ${n}`}
        readOnly={readOnly}
        onRemove={() => onRemove(recipient.uuid)}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
            gap: 2,
            mb: 1,
          }}
        >
          <NativeSelectField
            label="Type"
            value={recipient.typeCode || ""}
            disabled={readOnly}
            onChange={(e) => change({ typeCode: e.target.value || null })}
            slotProps={{
              htmlInput: { "aria-label": `Recipient ${n} type` },
            }}
            fullWidth
          >
            <option value="">Choose a type</option>
            {choicesFor(recipientTypes, recipient.typeCode).map((option) => (
              <option key={option.code} value={option.code}>
                {option.label}
              </option>
            ))}
          </NativeSelectField>
          <TextField
            label="Names"
            value={recipient.names || ""}
            disabled={readOnly}
            onChange={(e) => change({ names: e.target.value })}
            slotProps={{ htmlInput: { "aria-label": `Recipient ${n} names` } }}
            fullWidth
          />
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
      </CollapsibleItem>
    );
  },
);

export default RecipientRow;
