import { useEffect, useState } from "react";
import { ModelGeneral as General } from "avni-models";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { Title } from "react-admin";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  TextField,
} from "@mui/material";
import {
  createOwnItem,
  getCatalogue,
  getOwnItem,
  groupName,
  groupOptions,
  refusalMessage,
  updateOwnItem,
} from "./PersonalDataItemApi";
import { canEditPersonalDataItems, showPath } from "./PersonalDataItemAccess";

export const NO_PRIVILEGE =
  "You need Edit consent notice to change personal data items.";
const NO_WORDING_SET = "Avni's notice wording isn't set up on this server yet";

/**
 * Create when uuid is absent, edit otherwise. The page checks the privilege itself, so an address typed in
 * directly is read-only too. An edit sends back the item's translations as read, so a save never drops them.
 */
const PersonalDataItemForm = ({ uuid }) => {
  const navigate = useNavigate();
  const userInfo = useSelector((state) => state.app.userInfo);
  const canEdit = canEditPersonalDataItems(userInfo);
  const [catalogue, setCatalogue] = useState({ items: [], unavailable: false });
  const [catalogueError, setCatalogueError] = useState();
  const [stored, setStored] = useState();
  const [loadError, setLoadError] = useState();
  const [name, setName] = useState("");
  const [groupCode, setGroupCode] = useState("");
  const [isSensitive, setIsSensitive] = useState(false);
  const [saveError, setSaveError] = useState();
  const [saving, setSaving] = useState(false);
  // Made once when the form opens, so a retry after a lost reply is the same create, not a second one.
  const [newUuid] = useState(() => General.randomUUID());

  useEffect(() => {
    let ignore = false;
    getCatalogue()
      .then((result) => !ignore && setCatalogue(result))
      .catch((error) => !ignore && setCatalogueError(refusalMessage(error)));
    if (uuid)
      getOwnItem(uuid)
        .then((item) => {
          if (ignore) return;
          setStored(item);
          setName(item.name || "");
          setGroupCode(item.groupCode || "");
          setIsSensitive(!!item.isSensitive);
        })
        .catch((error) => !ignore && setLoadError(refusalMessage(error)));
    return () => {
      ignore = true;
    };
  }, [uuid]);

  const isEdit = !!uuid;
  const loaded = !isEdit || !!stored;
  const voided = !!(stored && stored.voided);
  const editable = canEdit && loaded && !voided;

  const groups = groupOptions(catalogue.items);
  // A group the catalogue has since retired stays visible on the item that has it.
  if (groupCode && !groups.includes(groupCode)) groups.push(groupCode);

  const complete = name.trim() !== "" && groupCode !== "";
  const blockedByCatalogue =
    !isEdit && groupOptions(catalogue.items).length === 0;

  const save = () => {
    setSaving(true);
    setSaveError(undefined);
    const item = { name: name.trim(), groupCode, isSensitive };
    if (!isEdit) item.uuid = newUuid;
    if (isEdit && stored.translations != null)
      item.translations = stored.translations;
    const request = isEdit ? updateOwnItem(uuid, item) : createOwnItem(item);
    return request
      .then((saved) => navigate(showPath((saved && saved.uuid) || uuid)))
      .catch((error) => {
        setSaveError(refusalMessage(error));
        setSaving(false);
      });
  };

  if (isEdit && loadError)
    return (
      <Box sx={{ boxShadow: 2, p: 3, bgcolor: "background.paper" }}>
        <Alert severity="error">{loadError}</Alert>
      </Box>
    );

  return (
    <Box sx={{ boxShadow: 2, p: 3, bgcolor: "background.paper" }}>
      <Title
        title={isEdit ? "Edit personal data item" : "New personal data item"}
      />
      {!canEdit && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {NO_PRIVILEGE}
        </Alert>
      )}
      {voided && (
        <Alert severity="info" sx={{ mb: 2 }}>
          This item is voided.
        </Alert>
      )}
      {!isEdit && catalogue.unavailable && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {NO_WORDING_SET}
        </Alert>
      )}
      {catalogueError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {catalogueError}
        </Alert>
      )}
      <Box
        sx={{ display: "flex", flexDirection: "column", gap: 2, maxWidth: 480 }}
      >
        <TextField
          name="name"
          label="Name"
          required
          size="small"
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={!editable}
        />
        <TextField
          select
          name="groupCode"
          label="Group"
          required
          size="small"
          value={groupCode}
          onChange={(event) => setGroupCode(event.target.value)}
          disabled={!editable}
          slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
        >
          <option value="" />
          {groups.map((group) => (
            <option key={group} value={group}>
              {groupName(catalogue.items, group)}
            </option>
          ))}
        </TextField>
        <FormControlLabel
          control={
            <Checkbox
              name="isSensitive"
              checked={isSensitive}
              onChange={(event) => setIsSensitive(event.target.checked)}
              disabled={!editable}
            />
          }
          label="Sensitive"
        />
      </Box>
      {saveError && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {saveError}
        </Alert>
      )}
      {editable && (
        <Box sx={{ mt: 2 }}>
          <Button
            variant="contained"
            color="primary"
            onClick={save}
            disabled={!complete || saving || blockedByCatalogue}
          >
            Save
          </Button>
        </Box>
      )}
    </Box>
  );
};

export default PersonalDataItemForm;
