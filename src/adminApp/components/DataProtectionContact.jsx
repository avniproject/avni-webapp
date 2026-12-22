import { useEffect, useState } from "react";
import { Grid, TextField, Typography } from "@mui/material";
import { httpClient as http } from "common/utils/httpClient";
import { getLocales } from "common/utils";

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

const labelOf = (field) => CONTACT_FIELDS.find((f) => f.field === field).label;

export const DataProtectionContact = ({
  hasEditPrivilege,
  dataDeletedIndicator,
}) => {
  const [contact, setContact] = useState();
  const [languages, setLanguages] = useState([]);

  useEffect(() => {
    http
      .fetchJson("/web/organisationConfig")
      .then((response) => response.json)
      .then(({ organisationConfig }) => {
        const settings = organisationConfig || {};
        setContact(settings.dataProtectionContact || {});
        setLanguages(
          getLocales({ settings }).filter((locale) => locale.id !== "en"),
        );
      });
  }, [dataDeletedIndicator]);

  if (!contact) return <div />;

  const translationText = (locale, field) =>
    (contact.translations &&
      contact.translations[locale] &&
      contact.translations[locale][field] &&
      contact.translations[locale][field].text) ||
    "";

  return (
    <Grid container direction={"column"} spacing={1} sx={{ mt: 2 }}>
      <Grid>
        <Typography variant="h5" sx={{ mb: 1 }}>
          Data protection contact
        </Typography>
      </Grid>
      {CONTACT_FIELDS.map(({ field, label }) => (
        <Grid key={field}>
          <TextField
            name={field}
            label={label}
            variant="outlined"
            size="small"
            autoComplete="off"
            value={contact[field] || ""}
            disabled={!hasEditPrivilege}
          />
        </Grid>
      ))}
      {languages.length > 0 && (
        <Grid>
          <Typography variant="h6" sx={{ mt: 1, mb: 1 }}>
            Translations
          </Typography>
        </Grid>
      )}
      {languages.map(({ id: locale, name: languageName }) => (
        <Grid key={locale} container direction={"column"} spacing={1}>
          <Grid>
            <Typography variant="subtitle1">{languageName}</Typography>
          </Grid>
          {TRANSLATABLE_FIELDS.map((field) => (
            <Grid key={field}>
              <TextField
                name={`translations.${locale}.${field}`}
                label={`${labelOf(field)} in ${languageName}`}
                variant="outlined"
                size="small"
                autoComplete="off"
                value={translationText(locale, field)}
                disabled={!hasEditPrivilege}
              />
            </Grid>
          ))}
        </Grid>
      ))}
    </Grid>
  );
};
