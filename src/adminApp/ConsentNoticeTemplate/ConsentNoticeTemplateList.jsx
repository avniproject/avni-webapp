import { useCallback, useEffect, useMemo, useState } from "react";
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
  TextField,
  Typography,
} from "@mui/material";
import {
  Datagrid,
  FunctionField,
  ListContextProvider,
  Button as RaButton,
  ResourceContextProvider,
  TextField as RaTextField,
  TopToolbar,
  useList,
} from "react-admin";
import { StyledBox, datagridStyles } from "../Util/Styles";
import { FileUpload as ImportIcon } from "@mui/icons-material";
import UploadDropzone from "common/components/aiAssistant/UploadDropzone";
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

// Reads a chosen file as text.
const readText = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });

// What a set file holds, from its own fields: the languages it has wording for, and how many items that wording has.
export const fileSummary = (set) => {
  const languages =
    set.languages &&
    typeof set.languages === "object" &&
    !Array.isArray(set.languages)
      ? set.languages
      : {};
  const locales = Object.keys(languages);
  const items = new Set(
    locales.flatMap((locale) =>
      languages[locale] && typeof languages[locale] === "object"
        ? Object.keys(languages[locale])
        : [],
    ),
  );
  const languageCount =
    locales.length === 1 ? "1 language" : `${locales.length} languages`;
  return {
    languages:
      locales.length > 0
        ? `${languageCount} (${languageNames(locales)})`
        : languageCount,
    items: items.size === 1 ? "1 item" : `${items.size} items`,
  };
};

const ConsentNoticeTemplateList = () => {
  const navigate = useNavigate();
  const [sets, setSets] = useState([]);
  const [message, setMessage] = useState();
  const [draftFrom, setDraftFrom] = useState();
  const [draftName, setDraftName] = useState("");
  const [file, setFile] = useState();
  const [fileName, setFileName] = useState();
  const [fileError, setFileError] = useState();
  const [importing, setImporting] = useState(false);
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

  const chooseFile = (text, chosen) => {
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
    setFileName(chosen && chosen.name);
    if (!isSet) {
      setFile(undefined);
      setFileError(NOT_A_SET);
      return NOT_A_SET;
    }
    setFile(parsed);
    setFileError(undefined);
    return undefined;
  };

  const pickFiles = async (files) => {
    const chosen = files[0];
    if (!chosen) return;
    chooseFile(await readText(chosen), chosen);
  };

  const openImport = () => {
    setFile(undefined);
    setFileName(undefined);
    setFileError(undefined);
    setImporting(true);
  };

  // A draft of the same name is replaced only after the question in the replace dialog is answered.
  const uploadFile = async () => {
    if (busy || !file) return;
    const sameNameDraft = sets.find(
      (set) => set.status === "draft" && set.name === file.name.trim(),
    );
    if (sameNameDraft) {
      setImporting(false);
      setReplacing(sameNameDraft);
      return;
    }
    await sendImport(file);
    setImporting(false);
  };

  const openSet = (uuid) => navigate(`/admin/consentNoticeTemplates/${uuid}`);
  // A row's own buttons act on that set without opening it.
  const onRowButton = (action) => (event) => {
    event.stopPropagation();
    action();
  };

  return (
    <StyledBox>
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 2,
          mb: 1,
        }}
      >
        <Typography variant="h5">Consent Notice Templates</Typography>
        <TopToolbar>
          <RaButton label="Import" onClick={openImport}>
            <ImportIcon />
          </RaButton>
        </TopToolbar>
      </Box>
      {message && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          onClose={() => setMessage(undefined)}
        >
          {message}
        </Alert>
      )}
      <TemplateSetGrid
        sets={sets}
        onOpen={openSet}
        onNewDraft={(set) =>
          onRowButton(() => {
            setDraftName("");
            setDraftMessage(undefined);
            setDraftFrom(set);
          })
        }
        onExport={(set) =>
          onRowButton(() => attempt(() => exportSet(set.uuid, set.name)))
        }
      />

      <Dialog
        open={importing}
        onClose={() => setImporting(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Import a template set</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            The set comes in as a draft. You can check and change it before you
            release it.
          </Typography>
          <UploadDropzone
            onFiles={pickFiles}
            disabled={busy}
            label="Drop a template set file (.json) here, or click to choose one"
            accept=".json,application/json"
            multiple={false}
          />
          {fileName && (
            <Box sx={{ mx: 2 }} data-testid="chosen-file">
              <Typography variant="subtitle2">{fileName}</Typography>
              {file && (
                <Typography variant="body2" color="text.secondary">
                  {`Set ${file.name.trim()} · ${fileSummary(file).languages} · ${fileSummary(file).items}`}
                </Typography>
              )}
            </Box>
          )}
          {fileError && (
            <Alert severity="error" sx={{ mx: 2, mt: 1 }}>
              {fileError}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setImporting(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={uploadFile}
            disabled={!file || busy}
          >
            Import as draft
          </Button>
        </DialogActions>
      </Dialog>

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
    </StyledBox>
  );
};

// The sets in the same table the other admin lists use. A click on a row opens that set.
const TemplateSetGrid = ({ sets, onOpen, onNewDraft, onExport }) => {
  const data = useMemo(
    () => sets.map((set) => ({ ...set, id: set.uuid })),
    [sets],
  );
  const listContext = useList({
    data,
    perPage: 1000,
    resource: "consentNoticeTemplate",
  });
  return (
    <ResourceContextProvider value="consentNoticeTemplate">
      <ListContextProvider value={listContext}>
        <Datagrid
          bulkActionButtons={false}
          rowClick={(id) => {
            onOpen(id);
            return false;
          }}
          empty={
            <Typography sx={{ p: 2 }} color="text.secondary">
              No template sets yet. Import a file to start one.
            </Typography>
          }
          sx={{ ...datagridStyles, minHeight: "auto" }}
        >
          <RaTextField source="name" label="Name" sortable={false} />
          <FunctionField
            label="Status"
            sortable={false}
            render={(set) => (
              <Chip
                size="small"
                label={set.status === "released" ? "Released" : "Draft"}
                color={set.status === "released" ? "success" : "default"}
              />
            )}
          />
          <FunctionField
            label="Languages"
            sortable={false}
            render={(set) => languageNames(set.locales)}
          />
          <FunctionField
            label=""
            sortable={false}
            textAlign="right"
            render={(set) => (
              <>
                <Button size="small" onClick={onNewDraft(set)}>
                  New draft
                </Button>
                <Button size="small" onClick={onExport(set)}>
                  Export
                </Button>
              </>
            )}
          />
        </Datagrid>
      </ListContextProvider>
    </ResourceContextProvider>
  );
};

export default ConsentNoticeTemplateList;
