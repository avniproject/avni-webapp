import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { ExpandMore } from "@mui/icons-material";
import { localeChoices } from "common/constants";
import NativeSelectField from "common/components/NativeSelectField";
import ExpandCollapseAll from "common/components/ExpandCollapseAll";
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
import {
  LOCALE_NAMES,
  blankExplanations,
  isMissing,
  refusalParts,
  wordingSections,
} from "./wordingGroups";

const formatted = (structure) => JSON.stringify(structure, null, 2);
const contentOf = (set, locale) => {
  const language = set.languages.find((l) => l.locale === locale);
  return (language && language.content) || {};
};

// One text of the wording table. An option's name and its sentences are rows of their own with no line between them.
// Memoised on plain values, with a stable onChange, so typing in one row does not re-render the others.
const WordingRow = memo(
  ({
    itemKey,
    item,
    what,
    first,
    last,
    blanks,
    missing,
    showEnglish,
    englishText,
    value,
    readOnly,
    onChange,
  }) => (
    <TableRow
      data-key={itemKey}
      data-missing={missing ? "true" : "false"}
      sx={last ? undefined : { "& > td": { borderBottom: 0, pb: 0 } }}
    >
      <TableCell sx={{ width: "30%", verticalAlign: "top" }}>
        {first && (
          <Typography variant="body2" sx={{ fontWeight: 500 }}>
            {item}
          </Typography>
        )}
        {what && <Typography variant="body2">{what}</Typography>}
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ fontFamily: "monospace", overflowWrap: "anywhere" }}
        >
          {itemKey}
        </Typography>
      </TableCell>
      {showEnglish && (
        <TableCell sx={{ verticalAlign: "top" }}>{englishText}</TableCell>
      )}
      <TableCell sx={{ verticalAlign: "top" }}>
        <TextField
          size="small"
          hiddenLabel
          fullWidth
          multiline
          disabled={readOnly}
          value={value}
          onChange={(e) => onChange(itemKey, e.target.value)}
          slotProps={{ htmlInput: { "aria-label": itemKey } }}
        />
        {blankExplanations(value || englishText, blanks).map(
          ({ blank, from }) => (
            <Typography
              key={blank}
              variant="caption"
              component="div"
              color="text.secondary"
              data-blank={blank}
            >
              {`${blank} is filled with ${from}.`}
            </Typography>
          ),
        )}
        {missing && (
          <Chip size="small" color="warning" label="Missing" sx={{ ml: 1 }} />
        )}
      </TableCell>
    </TableRow>
  ),
);

// The rows of one group: a list of options, under their own headings where the list has them.
const WordingTable = ({ parts, columns, children }) => (
  <TableContainer>
    <Table size="small">
      <TableHead>
        <TableRow>
          {columns.map((column) => (
            <TableCell key={column}>{column}</TableCell>
          ))}
        </TableRow>
      </TableHead>
      <TableBody>
        {parts.map(({ heading, rows }) => (
          <Fragment key={heading || ""}>
            {heading && (
              <TableRow data-part={heading}>
                <TableCell
                  colSpan={columns.length}
                  sx={{
                    backgroundColor: "grey.100",
                    color: "primary.main",
                    fontWeight: 700,
                  }}
                >
                  {heading}
                </TableCell>
              </TableRow>
            )}
            {rows.map((row, index) =>
              children(row, !rows[index + 1] || rows[index + 1].first),
            )}
          </Fragment>
        ))}
      </TableBody>
    </Table>
  </TableContainer>
);

// A refusal that lists problems shows one to a line, under the language it is about.
const RefusalText = ({ message }) => {
  const parts = refusalParts(message);
  if (!parts) return message;
  return (
    <>
      <Typography variant="body2" sx={{ fontWeight: 500 }}>
        {parts.lead}
      </Typography>
      {parts.groups.map(({ title, items }) => (
        <Box key={title} data-refusal-group={title} sx={{ mt: 0.5 }}>
          {title && <Typography variant="body2">{title}</Typography>}
          <Box component="ul" sx={{ m: 0, pl: 3 }}>
            {items.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </Box>
        </Box>
      ))}
      {parts.more && <Typography variant="body2">{parts.more}</Typography>}
    </>
  );
};

const ConsentNoticeTemplateEditor = () => {
  const { uuid } = useParams();
  const navigate = useNavigate();
  const [set, setSet] = useState();
  const [locale, setLocale] = useState("en");
  const [edits, setEdits] = useState({});
  const [message, setMessage] = useState();
  const [staleCopy, setStaleCopy] = useState(false);
  const [tab, setTab] = useState("wording");
  // Groups the person opened or closed; the others follow groupStartsOpen.
  const [openGroups, setOpenGroups] = useState({});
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

  // Worked out from the saved set, so typing leaves the rows where they are.
  const sections = useMemo(
    () => (set ? wordingSections(set.structure, set.languages) : []),
    [set],
  );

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

  const setAllGroups = (open) =>
    setOpenGroups(
      Object.fromEntries(
        sections.flatMap((section) =>
          section.groups.map((group) => [group.id, open]),
        ),
      ),
    );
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
          <RefusalText message={message} />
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
      <Tabs
        value={tab}
        onChange={(event, next) => setTab(next)}
        sx={{ mb: 2, borderBottom: 1, borderColor: "divider" }}
      >
        <Tab label="Notice text" value="wording" />
        <Tab label="Advanced: JSON structure" value="structure" />
      </Tabs>
      {tab === "structure" ? (
        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            The options this set has and their settings, written as JSON. The
            words are not here: they are under Notice text. Export gives you the
            whole file, with both. Change this only if you know the file format.
          </Typography>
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
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mb: 2 }}>
            <NativeSelectField
              label="Language"
              value={locale}
              onChange={(e) => pickLanguage(e.target.value)}
              slotProps={{ htmlInput: { "aria-label": "Language" } }}
              sx={{ width: 260 }}
            >
              {set.languages.map((l) => (
                <option key={l.locale} value={l.locale}>
                  {LOCALE_NAMES[l.locale] || l.locale}
                </option>
              ))}
            </NativeSelectField>
            {!readOnly && (
              <NativeSelectField
                label="Add language"
                value=""
                onChange={(e) => addThisLanguage(e.target.value)}
                slotProps={{ htmlInput: { "aria-label": "Add language" } }}
                sx={{ width: 260 }}
              >
                <option value="">Choose a language</option>
                {notAdded.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </NativeSelectField>
            )}
          </Box>
          <ExpandCollapseAll
            onExpand={() => setAllGroups(true)}
            onCollapse={() => setAllGroups(false)}
          />
          {sections.map((section) => (
            <Box key={section.id} data-section={section.id} sx={{ mb: 3 }}>
              <Typography variant="h6" gutterBottom>
                {section.title}
              </Typography>
              {section.groups.map((group) => {
                const missingCount = group.parts
                  .flatMap((part) => part.rows)
                  .filter((row) => isMissing(row, saved)).length;
                // A group starts open only when it has wording missing in this language.
                const isOpen =
                  group.id in openGroups
                    ? openGroups[group.id]
                    : missingCount > 0;
                return (
                  <Accordion
                    key={group.id}
                    expanded={isOpen}
                    onChange={(event, open) =>
                      setOpenGroups((prev) => ({ ...prev, [group.id]: open }))
                    }
                    disableGutters
                    variant="outlined"
                    data-group={group.id}
                  >
                    <AccordionSummary expandIcon={<ExpandMore />}>
                      <Box>
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 2 }}
                        >
                          <Typography sx={{ fontWeight: 500 }}>
                            {group.title}
                          </Typography>
                          <Typography color="text.secondary" variant="body2">
                            {group.options === 1
                              ? "1 item"
                              : `${group.options} items`}
                          </Typography>
                          {missingCount > 0 && (
                            <Chip
                              size="small"
                              color="warning"
                              label={`${missingCount} missing`}
                            />
                          )}
                        </Box>
                        <Typography color="text.secondary" variant="body2">
                          {group.help}
                        </Typography>
                      </Box>
                    </AccordionSummary>
                    <AccordionDetails sx={{ p: 0 }}>
                      <WordingTable
                        parts={group.parts}
                        columns={[
                          "Item",
                          ...(isEnglish ? [] : ["English"]),
                          LOCALE_NAMES[locale] || locale,
                        ]}
                      >
                        {(row, last) => (
                          <WordingRow
                            key={row.key}
                            itemKey={row.key}
                            item={row.item}
                            what={
                              row.optional ? `${row.what} (optional)` : row.what
                            }
                            first={row.first}
                            last={last}
                            blanks={row.blanks}
                            missing={isMissing(row, saved)}
                            showEnglish={!isEnglish}
                            englishText={english[row.key] || ""}
                            value={
                              row.key in edits
                                ? edits[row.key]
                                : saved[row.key] || ""
                            }
                            readOnly={readOnly}
                            onChange={changeWording}
                          />
                        )}
                      </WordingTable>
                    </AccordionDetails>
                  </Accordion>
                );
              })}
            </Box>
          ))}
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
