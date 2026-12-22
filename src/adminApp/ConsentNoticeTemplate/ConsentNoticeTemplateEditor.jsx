import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Chip,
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
  getSet,
  isStaleCopyRefusal,
  refusalMessage,
  saveLanguage,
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
const contentOf = (set, locale) => {
  const language = set.languages.find((l) => l.locale === locale);
  return (language && language.content) || {};
};

const ConsentNoticeTemplateEditor = () => {
  const { uuid } = useParams();
  const navigate = useNavigate();
  const [set, setSet] = useState();
  const [locale, setLocale] = useState("en");
  const [edits, setEdits] = useState({});
  const [message, setMessage] = useState();
  const [staleCopy, setStaleCopy] = useState(false);

  const load = useCallback(async () => {
    try {
      const loaded = await getSet(uuid);
      setSet(loaded);
      setLocale((current) =>
        loaded.languages.some((l) => l.locale === current)
          ? current
          : (loaded.languages[0] || {}).locale || "en",
      );
      setEdits({});
      setMessage(undefined);
      setStaleCopy(false);
    } catch (error) {
      setMessage(refusalMessage(error));
    }
  }, [uuid]);

  useEffect(() => {
    load();
  }, [load]);

  const dirty = Object.keys(edits).length > 0;

  const refused = (error) => {
    setStaleCopy(isStaleCopyRefusal(error));
    setMessage(refusalMessage(error));
  };

  const pickLanguage = (next) => {
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    setEdits({});
    setLocale(next);
  };

  const saveThisLanguage = async () => {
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
      setSet({
        ...set,
        version: reply.templateSetVersion,
        languages: set.languages.map((l) =>
          l.locale === locale ? { ...l, content: reply.content } : l,
        ),
      });
      setEdits({});
    } catch (error) {
      refused(error);
    }
  };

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

  return (
    <Box sx={{ p: 2 }}>
      <Button onClick={() => navigate("/consentNoticeTemplate")}>
        Back to the list
      </Button>
      <Typography variant="h5" gutterBottom>
        {set.name}{" "}
        <Chip
          size="small"
          label={set.status === "released" ? "Released" : "Draft"}
        />
      </Typography>
      {message && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            staleCopy ? <Button onClick={load}>Reload</Button> : undefined
          }
        >
          {message}
          {staleCopy && " Reloading loses what you typed."}
        </Alert>
      )}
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
                <TableRow
                  key={key}
                  data-key={key}
                  data-missing={missing ? "true" : "false"}
                >
                  <TableCell>{key}</TableCell>
                  {!isEnglish && <TableCell>{english[key] || ""}</TableCell>}
                  <TableCell>
                    <TextField
                      size="small"
                      fullWidth
                      multiline
                      value={shown}
                      onChange={(e) =>
                        setEdits({ ...edits, [key]: e.target.value })
                      }
                    />
                    {missing && (
                      <Chip
                        size="small"
                        color="warning"
                        label="Missing"
                        sx={{ ml: 1 }}
                      />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      <Box sx={{ mt: 2 }}>
        <Button
          variant="contained"
          onClick={saveThisLanguage}
          disabled={!dirty}
        >
          Save language
        </Button>
      </Box>
    </Box>
  );
};

export default ConsentNoticeTemplateEditor;
