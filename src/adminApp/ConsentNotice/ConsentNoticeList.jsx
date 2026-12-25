import { useEffect, useState } from "react";
import { Title } from "react-admin";
import {
  Alert,
  Box,
  Chip,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import reportsApi from "../../reports/api";
import { listVersions, refusalMessage } from "./ConsentNoticeApi";
import Types from "../SubjectType/Types";

// The server sets up consent only for these kinds of subject type (SubjectTypeConsentService.WRONG_TYPE).
export const ONLY_PERSON_TYPES =
  "Consent notices are only for Person and Individual subject types.";
export const offersConsent = (subjectType) =>
  !!subjectType && Types.offersConsent(subjectType.type);

export const noticePath = (subjectTypeUuid) =>
  `/appdesigner/consentNotice/${subjectTypeUuid}`;

// The row's summary from the subject type's versions: the live label, and whether a draft exists.
const summarise = (versions) => {
  const live = versions.find((version) => version.status === "live");
  return {
    liveLabel: live ? live.versionLabel : undefined,
    hasDraft: versions.some((v) => v.status === "draft"),
  };
};

const ConsentNoticeList = () => {
  const [subjectTypes, setSubjectTypes] = useState([]);
  const [rows, setRows] = useState({});
  const [message, setMessage] = useState();
  const [loaded, setLoaded] = useState(false);

  // One call per subject type; each row fills in, or shows its own refusal, on its own.
  useEffect(() => {
    let ignore = false;
    reportsApi
      .fetchOperationalModules()
      .then((modules) => {
        if (ignore) return;
        const types = ((modules && modules.subjectTypes) || []).filter(
          offersConsent,
        );
        setLoaded(true);
        setSubjectTypes(types);
        types.forEach((subjectType) =>
          listVersions(subjectType.uuid)
            .then(
              (versions) =>
                !ignore &&
                setRows((prev) => ({
                  ...prev,
                  [subjectType.uuid]: summarise(versions || []),
                })),
            )
            .catch(
              (error) =>
                !ignore &&
                setRows((prev) => ({
                  ...prev,
                  [subjectType.uuid]: { error: refusalMessage(error) },
                })),
            ),
        );
      })
      .catch((error) => !ignore && setMessage(refusalMessage(error)));
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <Box sx={{ p: 2 }}>
      <Title title="Consent Notices" />
      <Typography variant="h5" gutterBottom>
        Consent Notices
      </Typography>
      {message && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {message}
        </Alert>
      )}
      {loaded && subjectTypes.length === 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {`There is no Person or Individual subject type yet. ${ONLY_PERSON_TYPES}`}
        </Alert>
      )}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Subject type</TableCell>
              <TableCell>Live version</TableCell>
              <TableCell>Draft</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {subjectTypes.map((subjectType) => {
              const row = rows[subjectType.uuid];
              return (
                <TableRow
                  key={subjectType.uuid}
                  data-subject-type={subjectType.uuid}
                >
                  <TableCell>
                    <a href={`#${noticePath(subjectType.uuid)}`}>
                      {subjectType.name}
                    </a>
                  </TableCell>
                  <TableCell>
                    {!row ? null : row.error ? (
                      <Typography color="error" variant="body2">
                        {row.error}
                      </Typography>
                    ) : (
                      row.liveLabel || "No notice"
                    )}
                  </TableCell>
                  <TableCell>
                    {row && row.hasDraft && <Chip size="small" label="Draft" />}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default ConsentNoticeList;
