import { memo, useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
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
import { localeChoices } from "common/constants";
import {
  addLanguage,
  createDraftFrom,
  exportSet,
  getSet,
  isStaleCopyRefusal,
  refusalMessage,
  releaseSet,
  saveLanguage,
  saveStructure,
} from "./ConsentTemplateSetApi";

const LOCALE_NAMES = Object.fromEntries(
  localeChoices.map(({ id, name }) => [id, name]),
);
const CODE_LISTS = [
  "categories",
  "tags",
  "dataItems",
  "recipientTypes",
  "retentionTriggers",
  "retentionUnits",
  "withdrawalChannels",
  "withdrawalEffects",
  "rights",
  "domainSamples",
];

// The keys of every item a set carries: list codes first, in the structure's order, then the other keys, English first.
// Display only. The server decides whether a set can be released.
export const itemKeys = (structure, languages) => {
  const fromStructure = CODE_LISTS.flatMap((list) =>
    structure && structure[list] && typeof structure[list] === "object"
      ? Object.keys(structure[list]).map((code) => `${list}.${code}`)
      : [],
  );
  const english = languages.find((language) => language.locale === "en");
  const others = languages.filter((language) => language.locale !== "en");
  const fromContent = [english, ...others]
    .filter(Boolean)
    .flatMap((language) => Object.keys(language.content || {}));
  return [...new Set([...fromStructure, ...fromContent])];
};

const isBlank = (value) => typeof value !== "string" || value.trim() === "";
const formatted = (structure) => JSON.stringify(structure, null, 2);
const contentOf = (set, locale) => {
  const language = set.languages.find((l) => l.locale === locale);
  return (language && language.content) || {};
};

// One row of the wording table. Memoised, with a stable onChange, so typing in one row does not re-render the others.
const WordingRow = memo(
  ({
    itemKey,
    missing,
    showEnglish,
    englishText,
    value,
    readOnly,
    onChange,
  }) => (
    <TableRow data-key={itemKey} data-missing={missing ? "true" : "false"}>
      <TableCell>{itemKey}</TableCell>
      {showEnglish && <TableCell>{englishText}</TableCell>}
      <TableCell>
        <TextField
          size="small"
          fullWidth
          multiline
          disabled={readOnly}
          value={value}
          onChange={(e) => onChange(itemKey, e.target.value)}
          slotProps={{ htmlInput: { "aria-label": itemKey } }}
        />
        {missing && (
          <Chip size="small" color="warning" label="Missing" sx={{ ml: 1 }} />
        )}
      </TableCell>
    </TableRow>
  ),
);

const ConsentNoticeTemplateEditor = () => {
  const { uuid } = useParams();
  const navigate = useNavigate();
  const [set, setSet] = useState();
  const [locale, setLocale] = useState("en");
  const [edits, setEdits] = useState({});
  const [message, setMessage] = useState();
  const [staleCopy, setStaleCopy] = useState(false);
  const [tab, setTab] = useState("wording");
  const [structureText, setStructureText] = useState("");
  const [confirmingRelease, setConfirmingRelease] = useState(false);
  const [draftName, setDraftName] = useState();
  const [draftMessage, setDraftMessage] = useState();
  const [busy, setBusy] = useState(false);

  // Runs a request with the buttons that send it disabled, so a double click sends once.
  const whileBusy = async (action) => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  const load = useCallback(
    async (isStale = () => false) => {
      try {
        const loaded = await getSet(uuid);
        if (isStale()) return;
        setSet(loaded);
        setLocale((current) =>
          loaded.languages.some((l) => l.locale === current)
            ? current
            : (loaded.languages[0] || {}).locale || "en",
        );
        setEdits({});
        setStructureText(formatted(loaded.structure));
        setMessage(undefined);
        setStaleCopy(false);
      } catch (error) {
        if (isStale()) return;
        setMessage(refusalMessage(error));
      }
    },
    [uuid],
  );

  useEffect(() => {
    let ignore = false;
    load(() => ignore);
    return () => {
      ignore = true;
    };
  }, [load]);

  const changeWording = useCallback(
    (key, value) => setEdits((prev) => ({ ...prev, [key]: value })),
    [],
  );

  const structureDirty = !!set && structureText !== formatted(set.structure);
  const dirty = Object.keys(edits).length > 0 || structureDirty;

  const refused = (error) => {
    setStaleCopy(isStaleCopyRefusal(error));
    setMessage(refusalMessage(error));
  };

  const pickLanguage = (next) => {
    // Structure edits belong to the whole set, so they survive a language switch.
    if (
      Object.keys(edits).length > 0 &&
      !window.confirm("Discard unsaved changes?")
    )
      return;
    setEdits({});
    setLocale(next);
  };

  const saveThisLanguage = () =>
    whileBusy(async () => {
      setMessage(undefined);
      setStaleCopy(false);
      const saved = contentOf(set, locale);
      const body = { ...saved };
      Object.entries(edits).forEach(([key, value]) => {
        if (value === "" && !(key in saved)) return;
        body[key] = value;
      });
      try {
        const reply = await saveLanguage(set.uuid, set.version, locale, body);
        setSet((prev) => ({
          ...prev,
          version: reply.templateSetVersion,
          languages: prev.languages.map((l) =>
            l.locale === locale ? { ...l, content: reply.content } : l,
          ),
        }));
        setEdits({});
      } catch (error) {
        refused(error);
      }
    });

  const addThisLanguage = async (next) => {
    if (!next) return;
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    setMessage(undefined);
    setStaleCopy(false);
    try {
      await addLanguage(set.uuid, set.version, next);
      setLocale(next);
      await load();
      setTab("wording");
    } catch (error) {
      refused(error);
    }
  };

  const saveThisStructure = () =>
    whileBusy(async () => {
      setMessage(undefined);
      setStaleCopy(false);
      let parsed;
      try {
        parsed = JSON.parse(structureText);
      } catch (e) {
        setMessage("The structure is not valid JSON");
        return;
      }
      try {
        const updated = await saveStructure(set.uuid, set.version, parsed);
        setSet(updated);
        setStructureText(formatted(updated.structure));
      } catch (error) {
        refused(error);
      }
    });

  const release = () =>
    whileBusy(async () => {
      setConfirmingRelease(false);
      setMessage(undefined);
      setStaleCopy(false);
      try {
        const released = await releaseSet(set.uuid, set.version);
        setSet(released);
        setEdits({});
      } catch (error) {
        refused(error);
      }
    });

  const exportThisSet = async () => {
    setMessage(undefined);
    setStaleCopy(false);
    try {
      await exportSet(set.uuid, set.name);
    } catch (error) {
      setMessage(error.message);
    }
  };

  const startDraft = () =>
    whileBusy(async () => {
      setMessage(undefined);
      setDraftMessage(undefined);
      setStaleCopy(false);
      try {
        const created = await createDraftFrom(set.uuid, draftName);
        setDraftName(undefined);
        navigate(`/admin/consentNoticeTemplates/${created.uuid}`);
      } catch (error) {
        // The dialog stays open with the typed name, and carries the reason.
        setDraftMessage(refusalMessage(error));
      }
    });

  if (!set) {
    return (
      <Box sx={{ p: 2 }}>
        {message ? (
          <Alert severity="error">{message}</Alert>
        ) : (
          <Typography>Loading</Typography>
        )}
      </Box>
    );
  }

  const keys = itemKeys(set.structure, set.languages);
  const english = contentOf(set, "en");
  const saved = contentOf(set, locale);
  const isEnglish = locale === "en";
  const readOnly = set.status === "released";
  const notAdded = localeChoices.filter(
    ({ id }) => !set.languages.some((l) => l.locale === id),
  );

  return (
    <Box sx={{ p: 2 }}>
      <Button onClick={() => navigate("/admin/consentNoticeTemplate")}>
        Back to the list
      </Button>
      <Typography variant="h5" gutterBottom>
        {set.name}{" "}
        <Chip
          size="small"
          label={set.status === "released" ? "Released" : "Draft"}
        />
      </Typography>
      {readOnly && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Released sets can't be changed. Start a new draft from this one.
        </Alert>
      )}
      {message && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            staleCopy ? (
              <Button onClick={() => load()}>Reload</Button>
            ) : undefined
          }
        >
          {message}
          {staleCopy && " Reloading loses what you typed."}
        </Alert>
      )}
      <Box sx={{ mb: 2 }}>
        <Button onClick={exportThisSet}>Export</Button>
        <Button
          onClick={() => {
            setDraftMessage(undefined);
            setDraftName("");
          }}
        >
          New draft
        </Button>
        {!readOnly && (
          <Button
            variant="contained"
            onClick={() => setConfirmingRelease(true)}
            disabled={dirty || busy}
          >
            Release
          </Button>
        )}
        {!readOnly && dirty && (
          <Typography component="span" sx={{ ml: 1 }}>
            Save before releasing
          </Typography>
        )}
      </Box>
      <Box sx={{ mb: 2 }}>
        <Button
          variant={tab === "wording" ? "contained" : "text"}
          onClick={() => setTab("wording")}
        >
          Wording
        </Button>
        <Button
          variant={tab === "structure" ? "contained" : "text"}
          onClick={() => setTab("structure")}
        >
          Structure
        </Button>
      </Box>
      {tab === "structure" ? (
        <Box>
          <TextField
            multiline
            fullWidth
            minRows={12}
            value={structureText}
            disabled={readOnly}
            onChange={(e) => setStructureText(e.target.value)}
            slotProps={{
              htmlInput: {
                "aria-label": "Structure",
                style: { fontFamily: "monospace" },
              },
            }}
          />
          {!readOnly && (
            <Button
              variant="contained"
              sx={{ mt: 2 }}
              onClick={saveThisStructure}
              disabled={!structureDirty || busy}
            >
              Save structure
            </Button>
          )}
        </Box>
      ) : (
        <>
          <TextField
            select
            label="Language"
            value={locale}
            onChange={(e) => pickLanguage(e.target.value)}
            slotProps={{
              select: { native: true },
              htmlInput: { "aria-label": "Language" },
            }}
            sx={{ mb: 2, minWidth: 200 }}
          >
            {set.languages.map((l) => (
              <option key={l.locale} value={l.locale}>
                {LOCALE_NAMES[l.locale] || l.locale}
              </option>
            ))}
          </TextField>
          {!readOnly && (
            <TextField
              select
              label="Add language"
              value=""
              onChange={(e) => addThisLanguage(e.target.value)}
              slotProps={{
                select: { native: true },
                htmlInput: { "aria-label": "Add language" },
              }}
              sx={{ mb: 2, ml: 2, minWidth: 200 }}
            >
              <option value="">Add language</option>
              {notAdded.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </TextField>
          )}
          <TableContainer component={Paper}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Item</TableCell>
                  {!isEnglish && <TableCell>English</TableCell>}
                  <TableCell>{LOCALE_NAMES[locale] || locale}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {keys.map((key) => {
                  const missing = isBlank(saved[key]);
                  const shown = key in edits ? edits[key] : saved[key] || "";
                  return (
                    <WordingRow
                      key={key}
                      itemKey={key}
                      missing={missing}
                      showEnglish={!isEnglish}
                      englishText={english[key] || ""}
                      value={shown}
                      readOnly={readOnly}
                      onChange={changeWording}
                    />
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          {!readOnly && (
            <Box sx={{ mt: 2 }}>
              <Button
                variant="contained"
                onClick={saveThisLanguage}
                disabled={Object.keys(edits).length === 0 || busy}
              >
                Save language
              </Button>
            </Box>
          )}
        </>
      )}
      <Dialog
        open={confirmingRelease}
        onClose={() => setConfirmingRelease(false)}
      >
        <DialogTitle>Release {set.name}?</DialogTitle>
        <DialogContent>
          <Typography>
            Release {set.name}? Once released it can't be changed. The server
            refuses the release if any wording is missing.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmingRelease(false)}>Cancel</Button>
          <Button onClick={release} disabled={busy}>
            Yes, release
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={draftName !== undefined}
        onClose={() => setDraftName(undefined)}
      >
        <DialogTitle>New draft from {set.name}</DialogTitle>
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
            value={draftName || ""}
            onChange={(e) => setDraftName(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDraftName(undefined)}>Cancel</Button>
          <Button
            onClick={startDraft}
            disabled={(draftName || "").trim() === "" || busy}
          >
            Create draft
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ConsentNoticeTemplateEditor;
