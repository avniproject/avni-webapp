import { useEffect, useRef, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  Grid,
  TextField,
  Typography,
} from "@mui/material";
import { ExpandMore } from "@mui/icons-material";
import { useDispatch } from "react-redux";
import { httpClient as http } from "common/utils/httpClient";
import { getLocales } from "common/utils";
import { setOrganisationConfig } from "../../rootApp/ducks";

// The fields avni-server requires (DataProtectionContactValidator.REQUIRED_FIELDS), in the order shown.
export const CONTACT_FIELDS = [
  { field: "publicName", label: "Public name" },
  { field: "role", label: "Role" },
  { field: "name", label: "Contact name" },
  { field: "phone", label: "Phone" },
  { field: "email", label: "Email" },
  { field: "website", label: "Website" },
  { field: "staffTerm", label: "What field staff are called" },
];
// The only fields the server accepts a translation for (DataProtectionContactValidator.TRANSLATABLE_FIELDS).
export const TRANSLATABLE_FIELDS = ["publicName", "role", "staffTerm"];

// The word goes inside sentences such as "tell your health worker", so it names one person.
const ONE_PERSON =
  "One word or phrase for one person, as beneficiaries would say it";
const staffHint = (staffTerm) => (
  <>
    {`${ONE_PERSON}, such as "health worker".`}
    {staffTerm !== "" && (
      <span data-staff-preview style={{ display: "block" }}>
        {`The notice will say: "tell your ${staffTerm}"`}
      </span>
    )}
  </>
);

const labelOf = (field) => CONTACT_FIELDS.find((f) => f.field === field).label;
const trimmed = (value) => (typeof value === "string" ? value.trim() : "");

const storedTranslation = (contact, locale, field) =>
  (contact &&
    contact.translations &&
    contact.translations[locale] &&
    contact.translations[locale][field]) ||
  null;

// The editable copy: the seven fields, and the translation text by locale and field.
const draftOf = (contact, locales) => {
  const draft = { fields: {}, translations: {} };
  CONTACT_FIELDS.forEach(
    ({ field }) => (draft.fields[field] = contact[field] || ""),
  );
  locales.forEach((locale) => {
    draft.translations[locale] = {};
    TRANSLATABLE_FIELDS.forEach((field) => {
      const stored = storedTranslation(contact, locale, field);
      draft.translations[locale][field] = (stored && stored.text) || "";
    });
  });
  return draft;
};

/**
 * The contact as the server stores it. The server replaces the contact whole, so translations for a language the
 * organisation no longer uses are carried over as they were. A translation keeps the English it was made from
 * while its text is unchanged; new or changed text is marked as made from the English on the screen now.
 */
export const contactToSave = (stored, draft, locales) => {
  const contact = {};
  CONTACT_FIELDS.forEach(
    ({ field }) => (contact[field] = trimmed(draft.fields[field])),
  );
  const translations = {};
  Object.entries((stored && stored.translations) || {}).forEach(
    ([locale, byField]) => {
      if (!locales.includes(locale)) translations[locale] = byField;
    },
  );
  locales.forEach((locale) => {
    TRANSLATABLE_FIELDS.forEach((field) => {
      const text = trimmed(draft.translations[locale][field]);
      if (text === "") return;
      const before = storedTranslation(stored, locale, field);
      const source =
        before && before.text === text && typeof before.source === "string"
          ? before.source
          : contact[field];
      translations[locale] = {
        ...translations[locale],
        [field]: { text, source },
      };
    });
  });
  if (Object.keys(translations).length > 0) contact.translations = translations;
  return contact;
};

const refusalReason = (error) =>
  (error &&
    error.response &&
    error.response.data &&
    typeof error.response.data.message === "string" &&
    error.response.data.message) ||
  (error && error.message) ||
  "The server refused this without a reason.";

export const DataProtectionContact = ({
  hasEditPrivilege,
  dataDeletedIndicator,
}) => {
  const [stored, setStored] = useState();
  const [draft, setDraft] = useState();
  const [languages, setLanguages] = useState([]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState();
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState();
  // Counts loads. A save reply from before the latest load is ignored, so the newer load wins; edits
  // not yet saved when a reload happens are discarded.
  const loadCount = useRef(0);
  const dispatch = useDispatch();

  const locales = languages.map((language) => language.id);

  const show = (contact, localeIds) => {
    setStored(contact);
    setDraft(draftOf(contact, localeIds));
  };

  useEffect(() => {
    let ignore = false;
    loadCount.current += 1;
    http
      .fetchJson("/web/organisationConfig")
      .then((response) => response.json)
      .then(({ organisationConfig }) => {
        if (ignore) return;
        const settings = organisationConfig || {};
        const orgLanguages = getLocales({ settings }).filter(
          (locale) => locale.id !== "en",
        );
        setLanguages(orgLanguages);
        show(
          settings.dataProtectionContact || {},
          orgLanguages.map((language) => language.id),
        );
        setSaved(false);
        setError(undefined);
        setLoadError(undefined);
      })
      .catch((e) => {
        if (ignore) return;
        setDraft(undefined);
        setLoadError(refusalReason(e));
      });
    return () => {
      ignore = true;
    };
  }, [dataDeletedIndicator]);

  if (loadError)
    return (
      <Grid container direction={"column"} spacing={1} sx={{ mt: 2 }}>
        <Grid>
          <Alert severity="error">{loadError}</Alert>
        </Grid>
      </Grid>
    );
  if (!draft) return <div />;

  const changeField = (field, value) => {
    setSaved(false);
    setDraft({ ...draft, fields: { ...draft.fields, [field]: value } });
  };
  const changeTranslation = (locale, field, value) => {
    setSaved(false);
    setDraft({
      ...draft,
      translations: {
        ...draft.translations,
        [locale]: { ...draft.translations[locale], [field]: value },
      },
    });
  };

  const missingField = CONTACT_FIELDS.some(
    ({ field }) => trimmed(draft.fields[field]) === "",
  );

  // Made from English other than the English on the screen now, and not retranslated since.
  const needsReview = (locale, field) => {
    const before = storedTranslation(stored, locale, field);
    return (
      !!before &&
      typeof before.source === "string" &&
      trimmed(draft.translations[locale][field]) === before.text &&
      before.source !== trimmed(draft.fields[field])
    );
  };

  const save = () => {
    if (missingField || saving) return;
    setSaving(true);
    setSaved(false);
    setError(undefined);
    const startedAt = loadCount.current;
    const payload = {
      settings: {
        dataProtectionContact: contactToSave(stored, draft, locales),
      },
    };
    return http
      .put("/organisationConfig", payload)
      .then((response) => {
        if (startedAt !== loadCount.current) return;
        if (response.status === 200 || response.status === 201) {
          const settings = response.data.settings || {};
          show(
            settings.dataProtectionContact ||
              payload.settings.dataProtectionContact,
            locales,
          );
          dispatch(setOrganisationConfig(settings));
          setSaved(true);
        }
      })
      .catch(
        (e) => startedAt === loadCount.current && setError(refusalReason(e)),
      )
      .finally(() => setSaving(false));
  };

  const filledIn = (locale) =>
    TRANSLATABLE_FIELDS.filter(
      (field) => trimmed(draft.translations[locale][field]) !== "",
    ).length;
  const anyNeedsReview = (locale) =>
    TRANSLATABLE_FIELDS.some((field) => needsReview(locale, field));

  return (
    <Box>
      <Typography variant="h6">DPDP Contact</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Consent notices name this contact. A notice can't be published until
        every field is filled in.
      </Typography>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
          gap: 2,
        }}
      >
        {CONTACT_FIELDS.map(({ field, label }) => (
          <TextField
            key={field}
            name={field}
            label={label}
            variant="outlined"
            size="small"
            autoComplete="off"
            required
            fullWidth
            value={draft.fields[field]}
            onChange={(event) => changeField(field, event.target.value)}
            helperText={
              field === "staffTerm"
                ? staffHint(trimmed(draft.fields[field]))
                : undefined
            }
            disabled={!hasEditPrivilege}
          />
        ))}
      </Box>
      {languages.length > 0 && (
        <Box sx={{ mt: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 500, mb: 1 }}>
            Translations
          </Typography>
          {languages.map(({ id: locale, name: languageName }) => (
            <Accordion
              key={locale}
              variant="outlined"
              disableGutters
              defaultExpanded={anyNeedsReview(locale)}
              sx={{ "&:before": { display: "none" } }}
              data-language={locale}
            >
              <AccordionSummary expandIcon={<ExpandMore />}>
                <Typography sx={{ mr: 2 }}>{languageName}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {`${filledIn(locale)} of ${TRANSLATABLE_FIELDS.length} filled in`}
                </Typography>
                {anyNeedsReview(locale) && (
                  <Chip
                    label="Needs review"
                    color="warning"
                    size="small"
                    sx={{ ml: 2 }}
                  />
                )}
              </AccordionSummary>
              <AccordionDetails>
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                    gap: 2,
                  }}
                >
                  {TRANSLATABLE_FIELDS.map((field) => (
                    <Box key={field} data-translation={`${locale}.${field}`}>
                      <TextField
                        name={`translations.${locale}.${field}`}
                        label={`${labelOf(field)} in ${languageName}`}
                        variant="outlined"
                        size="small"
                        autoComplete="off"
                        fullWidth
                        value={draft.translations[locale][field]}
                        onChange={(event) =>
                          changeTranslation(locale, field, event.target.value)
                        }
                        helperText={
                          field === "staffTerm"
                            ? `${ONE_PERSON} in ${languageName}.`
                            : undefined
                        }
                        disabled={!hasEditPrivilege}
                      />
                      {needsReview(locale, field) && (
                        <Chip
                          label="Needs review"
                          color="warning"
                          size="small"
                          sx={{ mt: 1 }}
                        />
                      )}
                    </Box>
                  ))}
                </Box>
              </AccordionDetails>
            </Accordion>
          ))}
        </Box>
      )}
      {saved && (
        <Alert severity="success" sx={{ mt: 2 }}>
          Saved
        </Alert>
      )}
      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      )}
      {hasEditPrivilege && (
        <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 2 }}>
          <Button
            variant="contained"
            color="primary"
            onClick={save}
            disabled={missingField || saving}
          >
            Save
          </Button>
        </Box>
      )}
    </Box>
  );
};
