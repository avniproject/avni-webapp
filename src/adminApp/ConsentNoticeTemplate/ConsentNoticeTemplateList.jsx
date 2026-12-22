import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import FileUpload from "common/components/FileUpload";
import { localeChoices } from "common/constants";
import {
  createDraftFrom,
  exportSet,
  importSet,
  listSets,
  refusalMessage,
} from "./ConsentTemplateSetApi";

const LOCALE_NAMES = Object.fromEntries(
  localeChoices.map(({ id, name }) => [id, name]),
);
export const languageNames = (locales) =>
  (locales || []).map((locale) => LOCALE_NAMES[locale] || locale).join(", ");
const NOT_A_SET = "This file is not a consent template set.";

const ConsentNoticeTemplateList = () => {
  const navigate = useNavigate();
  const [sets, setSets] = useState([]);
  const [message, setMessage] = useState();
  const [draftFrom, setDraftFrom] = useState();
  const [draftName, setDraftName] = useState("");
  const [file, setFile] = useState();
  const [replacing, setReplacing] = useState();
  const [draftMessage, setDraftMessage] = useState();
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      setSets(await listSets());
    } catch (error) {
      setMessage(refusalMessage(error));
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const attempt = async (action) => {
    setMessage(undefined);
    try {
      await action();
    } catch (error) {
      setMessage(
        error && error.message && !error.status
          ? error.message
          : refusalMessage(error),
      );
    }
  };

  const whileBusy = async (action) => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  // The dialog stays open with the typed name when the server refuses, and carries the reason.
  const startDraft = () =>
    whileBusy(async () => {
      setDraftMessage(undefined);
      try {
        const created = await createDraftFrom(draftFrom.uuid, draftName);
        setDraftFrom(undefined);
        navigate(`/admin/consentNoticeTemplates/${created.uuid}`);
      } catch (error) {
        setDraftMessage(refusalMessage(error));
      }
    });

  // A refusal reloads the list, so a retry sends the version the server holds now.
  const sendImport = (exported, version) =>
    whileBusy(() =>
      attempt(async () => {
        setReplacing(undefined);
        try {
          const imported = await importSet(exported, version);
          navigate(`/admin/consentNoticeTemplates/${imported.uuid}`);
        } catch (error) {
          await reload();
          throw error;
        }
      }),
    );

  const chooseFile = (text) => {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      parsed = undefined;
    }
    const isSet =
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      typeof parsed.name === "string" &&
      parsed.name.trim() !== "";
    if (!isSet) {
      setFile(undefined);
      return NOT_A_SET;
    }
    setFile(parsed);
    return undefined;
  };

  const uploadFile = () => {
    if (busy) return;
    const sameNameDraft = sets.find(
      (set) => set.status === "draft" && set.name === file.name.trim(),
    );
    if (sameNameDraft) setReplacing(sameNameDraft);
    else sendImport(file);
  };

  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="h5" gutterBottom>
        Consent Notice Templates
      </Typography>
      {message && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          onClose={() => setMessage(undefined)}
        >
          {message}
        </Alert>
      )}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Languages</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {sets.map((set) => (
              <TableRow key={set.uuid}>
                <TableCell>{set.name}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={set.status === "released" ? "Released" : "Draft"}
                    color={set.status === "released" ? "success" : "default"}
                  />
                </TableCell>
                <TableCell>{languageNames(set.locales)}</TableCell>
                <TableCell align="right">
                  <Button
                    onClick={() =>
                      navigate(`/admin/consentNoticeTemplates/${set.uuid}`)
                    }
                  >
                    Open
                  </Button>
                  <Button
                    onClick={() => {
                      setDraftName("");
                      setDraftMessage(undefined);
                      setDraftFrom(set);
                    }}
                  >
                    New draft
                  </Button>
                  <Button
                    onClick={() => attempt(() => exportSet(set.uuid, set.name))}
                  >
                    Export
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Box sx={{ mt: 3 }}>
        <Typography variant="subtitle1">Import a file as a draft</Typography>
        <FileUpload
          onSelect={chooseFile}
          onUpload={uploadFile}
          canSelect={true}
          canUpload={!!file && !busy}
        />
      </Box>

      <Dialog open={!!draftFrom} onClose={() => setDraftFrom(undefined)}>
        <DialogTitle>New draft from {draftFrom && draftFrom.name}</DialogTitle>
        <DialogContent>
          {draftMessage && (
            <Alert severity="error" sx={{ mb: 1 }}>
              {draftMessage}
            </Alert>
          )}
          <TextField
            autoFocus
            margin="dense"
            label="Name of the new draft"
            type="text"
            fullWidth
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDraftFrom(undefined)}>Cancel</Button>
          <Button
            onClick={startDraft}
            disabled={draftName.trim() === "" || busy}
          >
            Create draft
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!replacing} onClose={() => setReplacing(undefined)}>
        <DialogTitle>Replace the draft?</DialogTitle>
        <DialogContent>
          <Typography>
            {replacing &&
              `A draft named ${replacing.name} already exists. Replace it with this file? Its structure and wording are replaced, and languages not in the file are removed.`}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReplacing(undefined)}>Cancel</Button>
          <Button
            onClick={() => sendImport(file, replacing.version)}
            disabled={busy}
          >
            Replace
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ConsentNoticeTemplateList;
