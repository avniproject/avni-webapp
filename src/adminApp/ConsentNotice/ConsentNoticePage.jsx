import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isEqual } from "lodash";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Title } from "react-admin";
import { Alert, Box, Button, Chip, Tab, Tabs, Typography } from "@mui/material";
import { Privilege } from "openchs-models";
import NativeSelectField from "../../common/components/NativeSelectField";
import UserInfo from "../../common/model/UserInfo";
import reportsApi from "../../reports/api";
import {
  cloneVersion,
  createDraft,
  getChanges,
  getContact,
  getLiveNotice,
  getOptions,
  getVersion,
  isDraftExistsRefusal,
  isStaleCopyRefusal,
  listOrgDataItems,
  listVersions,
  problemsOf,
  publishVersion,
  refusalMessage,
  saveVersion,
} from "./ConsentNoticeApi";
import { linkOptions } from "./linkOptions";
import { publishBlockers, publishWarnings } from "./publishChecks";
import { withAlwaysOn } from "./noticePreview";
import NoticeTab from "./NoticeTab";
import { ONLY_PERSON_TYPES, offersConsent } from "./ConsentNoticeList";
import PublishDialog from "./PublishDialog";

export const LIST_PATH = "/appdesigner/consentNotice";
const NOT_SAVED =
  "The notice wasn't saved. Each problem is shown next to its item.";
const DISCARD = "Discard unsaved changes?";
const ORGANISATION_DETAILS = "Organisation Details";
const ORGANISATION_DETAILS_PATH = "#/admin/organisationDetails";

// The live version's label when the change list says the contact changed since it was published.
const contactChangedSince = (changeCheck) => {
  const answer = changeCheck && changeCheck.changes;
  return answer &&
    answer.liveVersionLabel &&
    (answer.changes || []).some((change) => change.kind === "contactChanged")
    ? answer.liveVersionLabel
    : undefined;
};

// A contact blocker links to where the contact is filled in.
const BlockerLine = ({ blocker }) => {
  if (blocker.kind !== "contact") return <li>{blocker.message}</li>;
  const lead = blocker.message.endsWith(ORGANISATION_DETAILS)
    ? blocker.message.slice(0, -ORGANISATION_DETAILS.length)
    : `${blocker.message}. Fill it in on `;
  return (
    <li>
      {lead}
      <a href={ORGANISATION_DETAILS_PATH}>{ORGANISATION_DETAILS}</a>
    </li>
  );
};
const NONE = [];

// The notice as a save sends it. The server reads a purpose's three lists of codes only when each is there, so all
// three always are; the single list they replaced, tagCodes, is never sent.
const noticeToSave = ({ warnings, ...notice }, options) => ({
  ...notice,
  // The tab shows an always-on channel ticked even when the stored draft lacks it; send what it shows.
  withdrawalChannels: withAlwaysOn(options, notice.withdrawalChannels),
  purposes: (notice.purposes || []).map(({ tagCodes, ...purpose }) => ({
    ...purpose,
    conditionCodes: purpose.conditionCodes || [],
    collectionMethodCodes: purpose.collectionMethodCodes || [],
    internalTagCodes: purpose.internalTagCodes || [],
  })),
});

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
  const [orgDataItems, setOrgDataItems] = useState();
  // What a failed load of the forms or data items said; Publish stays off because its checks need both.
  const [loadError, setLoadError] = useState();
  const [versions, setVersions] = useState();
  const [notice, setNotice] = useState();
  const [edited, setEdited] = useState();
  const [options, setOptions] = useState();
  // The live notice with its text as published, while the page shows that version.
  const [liveNotice, setLiveNotice] = useState();
  const [domain, setDomain] = useState("");
  const [message, setMessage] = useState();
  const [staleCopy, setStaleCopy] = useState(false);
  const [problems, setProblems] = useState([]);
  const [blockers, setBlockers] = useState([]);
  // While the publish dialog is open: {changes | changesError, warnings, error, stale}.
  const [publishing, setPublishing] = useState();
  // What changed since the live version, read when a draft opens: {changes} or {error}. Drives the contact banner.
  const [changeCheck, setChangeCheck] = useState();
  const [busy, setBusy] = useState(false);

  // Every request takes a guard when it starts; the guard reads stale once the page has moved to another subject
  // type or closed, so a late answer for the old one is dropped. One count serves them all.
  const generation = useRef(0);
  const guard = () => {
    const started = generation.current;
    return () => generation.current !== started;
  };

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

  // The server's copy, and the working copy the tab edits; they differ while there are unsaved edits.
  const showVersion = useCallback((tree) => {
    setNotice(tree);
    setEdited(tree);
    setProblems([]);
    setStaleCopy(false);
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
        setChangeCheck(undefined);
        if (tree.status === "live") {
          // Without the published text the page only leaves its sentences out, so a failure is not worth a message.
          getLiveNotice(subjectTypeUuid)
            .then((published) => !isStale() && setLiveNotice(published))
            .catch(() => {});
        }
        if (tree.status !== "draft") return;
        try {
          const changes = await getChanges(tree.uuid);
          if (!isStale()) setChangeCheck({ changes });
        } catch (error) {
          if (!isStale()) setChangeCheck({ error: refusalMessage(error) });
        }
      } catch (error) {
        if (!isStale()) setMessage(refusalMessage(error));
      }
    },
    [subjectTypeUuid, showVersion],
  );

  useEffect(() => {
    generation.current += 1;
    const isStale = guard();
    setBusy(false);
    setBlockers([]);
    setPublishing(undefined);
    setProblems([]);
    setStaleCopy(false);
    setDomain("");
    setVersions(undefined);
    showVersion(undefined);
    setOptions(undefined);
    setLiveNotice(undefined);
    setMessage(undefined);
    setChangeCheck(undefined);
    setModules(undefined);
    setOrgDataItems(undefined);
    setLoadError(undefined);
    load(isStale);
    reportsApi
      .fetchOperationalModules()
      .then((json) => !isStale() && setModules(json))
      .catch((error) => !isStale() && setLoadError(refusalMessage(error)));
    getContact()
      .then((json) => !isStale() && setContact(json))
      .catch((error) => !isStale() && setMessage(refusalMessage(error)));
    listOrgDataItems()
      .then((items) => !isStale() && setOrgDataItems(items || []))
      .catch((error) => !isStale() && setLoadError(refusalMessage(error)));
    return () => {
      generation.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, showVersion]);

  const offered = useMemo(
    () => linkOptions(modules, subjectTypeUuid),
    [modules, subjectTypeUuid],
  );
  // The publish checks need both lists; until they are in, nothing is checked against them.
  const checksReady = !!modules && !!orgDataItems;
  const subjectTypeName =
    (offered.registration && offered.registration.name) || "";
  const isDraft = !!notice && notice.status === "draft";
  const hasDraft =
    !!versions && versions.some((version) => version.status === "draft");
  const readOnly = !canEdit || !isDraft;
  const dirty = !!notice && !!edited && !isEqual(notice, edited);

  // A browser close or reload with unsaved edits asks first, as leaving by the Back button does.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = DISCARD;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const clearMessages = () => {
    setMessage(undefined);
    setStaleCopy(false);
    setProblems([]);
    setBlockers([]);
  };

  // A refusal naming items is shown item by item; any other at the top. A stale copy offers Reload.
  const refused = (error) => {
    const itemProblems = problemsOf(error);
    setProblems(itemProblems);
    setStaleCopy(isStaleCopyRefusal(error));
    setMessage(itemProblems.length > 0 ? NOT_SAVED : refusalMessage(error));
  };

  // The whole notice, every purpose, recipient and field, with the version it was read at. warnings are the
  // server's answer, not part of the notice.
  const save = () =>
    whileBusy(async () => {
      clearMessages();
      const isStale = guard();
      try {
        const saved = await saveVersion(
          notice.uuid,
          noticeToSave(edited, options),
        );
        if (!isStale()) showVersion(saved);
      } catch (error) {
        if (!isStale()) refused(error);
      }
    });

  const reload = () =>
    whileBusy(async () => {
      clearMessages();
      await load(guard());
    });

  // Anything blocking is listed and no dialog opens. Otherwise the dialog opens with what changed since the live
  // version; a refusal to read the changes is shown in it, and the label and choice can still be made.
  const beginPublish = () =>
    whileBusy(async () => {
      clearMessages();
      const found = publishBlockers(notice, contact, {
        offered: checksReady ? offered : undefined,
        orgDataItems,
      });
      setBlockers(found);
      if (found.length > 0) return;
      const warnings = publishWarnings(notice, modules);
      const isStale = guard();
      try {
        const changes = await getChanges(notice.uuid);
        if (!isStale()) setPublishing({ changes, warnings });
      } catch (error) {
        if (!isStale())
          setPublishing({ changesError: refusalMessage(error), warnings });
      }
    });

  // Publishes with the version the draft was read at. Every refusal stays in the dialog, the draft untouched.
  const confirmPublish = (choice) =>
    whileBusy(async () => {
      setPublishing((prev) =>
        prev ? { ...prev, error: undefined, stale: false } : prev,
      );
      const isStale = guard();
      try {
        await publishVersion(notice.uuid, {
          ...choice,
          version: notice.version,
        });
        if (isStale()) return;
        setPublishing(undefined);
        await load(isStale);
      } catch (error) {
        if (isStale()) return;
        setPublishing((prev) =>
          prev
            ? {
                ...prev,
                error: refusalMessage(error),
                stale: isStaleCopyRefusal(error),
              }
            : prev,
        );
      }
    });

  const reloadFromDialog = () => {
    setPublishing(undefined);
    reload();
  };

  const clone = () =>
    whileBusy(async () => {
      clearMessages();
      const isStale = guard();
      try {
        await cloneVersion(notice.uuid);
        await load(isStale);
      } catch (error) {
        if (isStale()) return;
        setMessage(refusalMessage(error));
        if (isDraftExistsRefusal(error)) await load(isStale);
      }
    });

  const start = () =>
    whileBusy(async () => {
      setMessage(undefined);
      const isStale = guard();
      try {
        const created = await createDraft(subjectTypeUuid, domain);
        if (isStale()) return;
        setVersions((prev) => [created, ...(prev || [])]);
        const ownOptions = await getOptions(created.templateSetUuid);
        if (isStale()) return;
        setOptions(ownOptions);
        showVersion(created);
        setChangeCheck(undefined);
      } catch (error) {
        if (isStale()) return;
        setMessage(refusalMessage(error));
        if (isDraftExistsRefusal(error)) await load(isStale);
      }
    });

  const back = () => {
    if (dirty && !window.confirm(DISCARD)) return;
    navigate(LIST_PATH);
  };

  // A subject type of another kind, opened by its address, gets the reason in place of the editor.
  const thisSubjectType =
    modules &&
    (modules.subjectTypes || []).find(
      (subjectType) => subjectType.uuid === subjectTypeUuid,
    );
  if (thisSubjectType && !offersConsent(thisSubjectType))
    return (
      <Box sx={{ p: 2 }}>
        <Title title="Consent Notices" />
        <Button onClick={back}>Back to the list</Button>
        <Alert severity="info" sx={{ mt: 1 }}>
          {`${thisSubjectType.name} is a ${thisSubjectType.type} subject type. ${ONLY_PERSON_TYPES}`}
        </Alert>
      </Box>
    );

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
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            staleCopy ? <Button onClick={reload}>Reload</Button> : undefined
          }
        >
          {message}
          {staleCopy && " Reloading loses what you typed."}
        </Alert>
      )}
      {loadError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {`Publishing is off because the forms or data items did not load: ${loadError}`}
        </Alert>
      )}
      {isDraft && contactChangedSince(changeCheck) && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {`The organisation's DPDP contact changed after version ${contactChangedSince(changeCheck)} was published.`}
        </Alert>
      )}
      {isDraft && changeCheck && changeCheck.error && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {`Could not check what changed since the live version: ${changeCheck.error}`}
        </Alert>
      )}
      {blockers.length > 0 && (
        <Alert severity="error" sx={{ mb: 2 }}>
          The notice can't be published yet:
          <ul>
            {blockers.map((blocker, index) => (
              <BlockerLine key={index} blocker={blocker} />
            ))}
          </ul>
        </Alert>
      )}
      {notice && (notice.warnings || []).length > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {notice.warnings.map((warning, index) => (
            <div key={index}>{warning.message}</div>
          ))}
        </Alert>
      )}
      {versions && !notice && (
        <Box sx={{ mb: 2 }}>
          <Typography gutterBottom>
            No notice yet. Start one from the sample for your domain.
          </Typography>
          <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
            <NativeSelectField
              label="Domain"
              value={domain}
              disabled={!canEdit}
              onChange={(e) => setDomain(e.target.value)}
              slotProps={{ htmlInput: { "aria-label": "Domain" } }}
              sx={{ width: 320 }}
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
            </NativeSelectField>
            <Button
              variant="contained"
              onClick={start}
              disabled={!canEdit || !domain || busy}
            >
              Start
            </Button>
          </Box>
        </Box>
      )}
      {notice && (
        <>
          <Box sx={{ mb: 2 }}>
            {isDraft && (
              <>
                <Button
                  variant="contained"
                  onClick={save}
                  disabled={readOnly || !dirty || busy}
                  sx={{ mr: 1 }}
                >
                  Save
                </Button>
                <Button
                  variant="contained"
                  onClick={beginPublish}
                  disabled={readOnly || dirty || busy || !checksReady}
                >
                  Publish
                </Button>
                {!readOnly && dirty && (
                  <Typography component="span" sx={{ ml: 1 }}>
                    Save before publishing
                  </Typography>
                )}
              </>
            )}
            {!isDraft && !hasDraft && (
              <Button
                variant="contained"
                onClick={clone}
                disabled={!canEdit || busy}
              >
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
            orgDataItems={orgDataItems || NONE}
            contact={contact}
            liveNotice={liveNotice}
            readOnly={readOnly}
            problems={problems}
            onChange={setEdited}
          />
        </>
      )}
      {publishing && (
        <PublishDialog
          open
          changes={publishing.changes}
          changesError={publishing.changesError}
          warnings={publishing.warnings}
          busy={busy}
          error={publishing.error}
          onReload={publishing.stale ? reloadFromDialog : undefined}
          onCancel={() => setPublishing(undefined)}
          onConfirm={confirmPublish}
        />
      )}
    </Box>
  );
};

export default ConsentNoticePage;
