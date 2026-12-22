import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Title } from "react-admin";
import {
  Alert,
  Box,
  Button,
  Chip,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { Privilege } from "openchs-models";
import UserInfo from "../../common/model/UserInfo";
import reportsApi from "../../reports/api";
import {
  createDraft,
  getContact,
  getOptions,
  getVersion,
  isDraftExistsRefusal,
  listOrgDataItems,
  listVersions,
  refusalMessage,
} from "./ConsentNoticeApi";
import { linkOptions } from "./linkOptions";
import NoticeTab from "./NoticeTab";

export const LIST_PATH = "/appdesigner/consentNotice";
const STATUS_NAMES = { draft: "Draft", live: "Live", superseded: "Replaced" };

// The version the page opens: the draft when there is one, else the live version, else none.
const versionToOpen = (versions) =>
  versions.find((version) => version.status === "draft") ||
  versions.find((version) => version.status === "live");

const ConsentNoticePage = () => {
  const { subjectTypeUuid } = useParams();
  const navigate = useNavigate();
  const userInfo = useSelector((state) => state.app.userInfo);
  const canEdit =
    !!userInfo &&
    UserInfo.hasPrivilege(userInfo, Privilege.PrivilegeType.EditConsentNotice);

  const [modules, setModules] = useState();
  const [contact, setContact] = useState(null);
  const [orgDataItems, setOrgDataItems] = useState([]);
  const [versions, setVersions] = useState();
  const [notice, setNotice] = useState();
  const [edited, setEdited] = useState();
  const [options, setOptions] = useState();
  const [domain, setDomain] = useState("");
  const [message, setMessage] = useState();
  const [busy, setBusy] = useState(false);

  // Runs a request with the buttons that send it disabled, so a double click sends once.
  const whileBusy = async (action) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  const showVersion = useCallback((tree) => {
    setNotice(tree);
    setEdited(tree);
  }, []);

  // Everything for one subject type. isStale is true once the page has moved to another subject type or closed,
  // so a late answer for the old one is dropped.
  const load = useCallback(
    async (isStale = () => false) => {
      try {
        const list = (await listVersions(subjectTypeUuid)) || [];
        if (isStale()) return;
        setVersions(list);
        const toOpen = versionToOpen(list);
        if (!toOpen) {
          showVersion(undefined);
          const latest = await getOptions(undefined);
          if (!isStale()) setOptions(latest);
          return;
        }
        const tree = await getVersion(toOpen.uuid);
        if (isStale()) return;
        const ownOptions = await getOptions(tree.templateSetUuid);
        if (isStale()) return;
        setOptions(ownOptions);
        showVersion(tree);
      } catch (error) {
        if (!isStale()) setMessage(refusalMessage(error));
      }
    },
    [subjectTypeUuid, showVersion],
  );

  useEffect(() => {
    let ignore = false;
    const isStale = () => ignore;
    setVersions(undefined);
    showVersion(undefined);
    setOptions(undefined);
    setMessage(undefined);
    load(isStale);
    reportsApi
      .fetchOperationalModules()
      .then((json) => !isStale() && setModules(json))
      .catch((error) => !isStale() && setMessage(refusalMessage(error)));
    getContact()
      .then((json) => !isStale() && setContact(json))
      .catch((error) => !isStale() && setMessage(refusalMessage(error)));
    listOrgDataItems()
      .then((items) => !isStale() && setOrgDataItems(items || []))
      .catch((error) => !isStale() && setMessage(refusalMessage(error)));
    return () => {
      ignore = true;
    };
  }, [load, showVersion]);

  const offered = useMemo(
    () => linkOptions(modules, subjectTypeUuid),
    [modules, subjectTypeUuid],
  );
  const subjectTypeName =
    (offered.registration && offered.registration.name) || "";
  const isDraft = !!notice && notice.status === "draft";
  const hasDraft =
    !!versions && versions.some((version) => version.status === "draft");
  const readOnly = !canEdit || !isDraft;

  const start = () =>
    whileBusy(async () => {
      setMessage(undefined);
      try {
        const created = await createDraft(subjectTypeUuid, domain);
        setVersions((prev) => [created, ...(prev || [])]);
        setOptions(await getOptions(created.templateSetUuid));
        showVersion(created);
      } catch (error) {
        setMessage(refusalMessage(error));
        if (isDraftExistsRefusal(error)) await load();
      }
    });

  const back = () => navigate(LIST_PATH);

  return (
    <Box sx={{ p: 2 }}>
      <Title title="Consent Notices" />
      <Button onClick={back}>Back to the list</Button>
      <Typography variant="h5" gutterBottom>
        {subjectTypeName} consent notice{" "}
        {notice && (
          <Chip
            size="small"
            label={
              notice.versionLabel
                ? `${STATUS_NAMES[notice.status]} ${notice.versionLabel}`
                : STATUS_NAMES[notice.status]
            }
          />
        )}
      </Typography>
      {!canEdit && (
        <Alert severity="info" sx={{ mb: 2 }}>
          You do not have access to edit this notice
        </Alert>
      )}
      {notice && !isDraft && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {`Version ${notice.versionLabel} is ${notice.status === "live" ? "live" : "replaced"}. A published version can't be changed.${hasDraft ? "" : " Clone it to make a new draft."}`}
        </Alert>
      )}
      {message && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {message}
        </Alert>
      )}
      {versions && !notice && (
        <Box sx={{ mb: 2 }}>
          <Typography gutterBottom>
            No notice yet. Start one from the sample for your domain.
          </Typography>
          <TextField
            select
            label="Domain"
            value={domain}
            disabled={!canEdit}
            onChange={(e) => setDomain(e.target.value)}
            slotProps={{
              select: { native: true },
              htmlInput: { "aria-label": "Domain" },
            }}
            sx={{ minWidth: 240, mr: 2 }}
          >
            <option value="">Choose a domain</option>
            {(
              (options && options.lists && options.lists.domainSamples) ||
              []
            ).map((sample) => (
              <option key={sample.code} value={sample.code}>
                {sample.label}
              </option>
            ))}
          </TextField>
          <Button
            variant="contained"
            onClick={start}
            disabled={!canEdit || !domain || busy}
          >
            Start
          </Button>
        </Box>
      )}
      {notice && (
        <>
          <Box sx={{ mb: 2 }}>
            {isDraft && (
              <>
                <Button
                  variant="contained"
                  disabled={readOnly || busy}
                  sx={{ mr: 1 }}
                >
                  Save
                </Button>
                <Button variant="contained" disabled={readOnly || busy}>
                  Publish
                </Button>
              </>
            )}
            {!isDraft && !hasDraft && (
              <Button variant="contained" disabled={!canEdit || busy}>
                Clone
              </Button>
            )}
          </Box>
          <Tabs value="notice">
            <Tab label="Notice" value="notice" />
            <Tab label="Text & translations" value="text" disabled />
            <Tab label="Preview" value="preview" disabled />
          </Tabs>
          <Typography variant="caption" display="block" sx={{ mb: 2 }}>
            Text & translations and Preview come in a later release.
          </Typography>
          <NoticeTab
            notice={edited}
            options={options}
            offered={offered}
            orgDataItems={orgDataItems}
            readOnly={readOnly}
            onChange={setEdited}
          />
        </>
      )}
    </Box>
  );
};

export default ConsentNoticePage;
