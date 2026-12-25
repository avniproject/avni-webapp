import { useEffect, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  IconButton,
  Typography,
} from "@mui/material";
import { Delete, ExpandMore } from "@mui/icons-material";

// One purpose or recipient that opens and closes. Closed, it shows its title and a one-line summary.
// It opens by itself when a save names a problem in it, so no problem stays hidden, and follows Expand all.
const CollapsibleItem = ({
  dataAttribute,
  title,
  summary,
  startsOpen,
  hasProblems,
  removeLabel,
  readOnly,
  onRemove,
  expandSignal,
  children,
}) => {
  const [open, setOpen] = useState(!!startsOpen || !!hasProblems);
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
      variant="outlined"
      disableGutters
      sx={{
        mb: 1.5,
        borderColor: hasProblems ? "error.main" : undefined,
        "&:before": { display: "none" },
      }}
      {...dataAttribute}
    >
      <Box sx={{ display: "flex", alignItems: "center", pr: 1 }}>
        <AccordionSummary expandIcon={<ExpandMore />} sx={{ flex: 1 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 500 }}>{title}</Typography>
            {summary && (
              <Typography variant="body2" color="text.secondary">
                {summary}
              </Typography>
            )}
          </Box>
        </AccordionSummary>
        <IconButton
          aria-label={removeLabel}
          title={removeLabel}
          disabled={readOnly}
          onClick={onRemove}
        >
          <Delete />
        </IconButton>
      </Box>
      <AccordionDetails sx={{ pt: 1 }}>{children}</AccordionDetails>
    </Accordion>
  );
};

export default CollapsibleItem;
