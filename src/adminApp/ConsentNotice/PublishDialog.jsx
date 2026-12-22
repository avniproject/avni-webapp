import { useState } from "react";
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  List,
  ListItem,
  Radio,
  RadioGroup,
  TextField,
  Typography,
} from "@mui/material";

const ASK = "ask";
const DONT_ASK = "dontAsk";

const ChangeList = ({ changes, changesError }) => {
  if (changesError)
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        {`Could not read what changed since the live version: ${changesError}`}
      </Alert>
    );
  if (!changes) return null;
  if (!changes.liveVersionLabel)
    return (
      <Typography sx={{ mb: 2 }}>
        This is the first version of this notice.
      </Typography>
    );
  if (changes.changes.length === 0)
    return (
      <Typography
        sx={{ mb: 2 }}
      >{`Nothing has changed since version ${changes.liveVersionLabel}.`}</Typography>
    );
  return (
    <>
      <Typography>{`Changes since version ${changes.liveVersionLabel}`}</Typography>
      <List dense sx={{ mb: 2 }}>
        {changes.changes.map((change, index) => (
          <ListItem
            key={index}
            data-change={change.kind}
            data-fresh={change.needsFreshConsent ? "true" : "false"}
          >
            {change.text}
            {change.needsFreshConsent && (
              <Chip
                size="small"
                color="warning"
                label="Asks people again"
                sx={{ ml: 1 }}
              />
            )}
          </ListItem>
        ))}
      </List>
    </>
  );
};

// The one confirmation before a notice is published (plan decision 24). The label and the consent-again choice start
// from the server's suggestion and can be changed; nothing is sent until Confirm. Opened afresh for each publish.
const PublishDialog = ({
  open,
  changes,
  changesError,
  warnings,
  busy,
  error,
  onReload,
  onCancel,
  onConfirm,
}) => {
  const [label, setLabel] = useState((changes && changes.suggestedLabel) || "");
  const [reconsent, setReconsent] = useState(
    changes ? changes.suggestedReconsent !== false : true,
  );

  return (
    <Dialog
      open={!!open}
      onClose={() => !busy && onCancel()}
      fullWidth
      maxWidth="md"
    >
      <DialogTitle>Publish this notice?</DialogTitle>
      <DialogContent>
        <ChangeList changes={changes} changesError={changesError} />
        {(warnings || []).length > 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {warnings.map((warning, index) => (
              <div key={index}>{warning.message}</div>
            ))}
          </Alert>
        )}
        <TextField
          label="Version label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          helperText="In the form year.major.minor, such as 2026.1.0"
          slotProps={{ htmlInput: { "aria-label": "Version label" } }}
          sx={{ mb: 2 }}
        />
        <RadioGroup
          value={reconsent ? ASK : DONT_ASK}
          onChange={(e) => setReconsent(e.target.value === ASK)}
        >
          <FormControlLabel
            value={ASK}
            label="Ask people to consent again"
            control={
              <Radio
                slotProps={{
                  input: { "aria-label": "Ask people to consent again" },
                }}
              />
            }
          />
          <FormControlLabel
            value={DONT_ASK}
            label="No new consent needed"
            control={
              <Radio
                slotProps={{ input: { "aria-label": "No new consent needed" } }}
              />
            }
          />
        </RadioGroup>
        {error && (
          <Alert
            severity="error"
            sx={{ mt: 2 }}
            action={
              onReload ? <Button onClick={onReload}>Reload</Button> : undefined
            }
          >
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button disabled={!!busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disabled={label.trim() === "" || busy}
          onClick={() =>
            onConfirm({
              versionLabel: label.trim(),
              reconsentRequired: reconsent,
            })
          }
        >
          Confirm
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default PublishDialog;
