import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { Title } from "react-admin";
import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import { Add, Delete, Edit } from "@mui/icons-material";
import {
  getCatalogue,
  groupName,
  groupOptions,
  isRetired,
  listOwnItems,
  refusalMessage,
  voidOwnItem,
} from "./PersonalDataItemApi";
import {
  canEditPersonalDataItems,
  createPath,
  editPath,
  showPath,
} from "./PersonalDataItemAccess";

export const NO_WORDING_SET =
  "Avni's notice wording isn't set up on this server yet";

const PersonalDataItems = () => {
  const navigate = useNavigate();
  const userInfo = useSelector((state) => state.app.userInfo);
  const canEdit = canEditPersonalDataItems(userInfo);
  const [catalogue, setCatalogue] = useState({ items: [], unavailable: false });
  const [catalogueError, setCatalogueError] = useState();
  const [ownItems, setOwnItems] = useState([]);
  const [ownError, setOwnError] = useState();
  const [voidError, setVoidError] = useState();
  const [voiding, setVoiding] = useState([]);

  // Each list loads on its own, so one failing does not blank the other.
  const loadOwnItems = useCallback(
    () =>
      listOwnItems()
        .then((items) => {
          setOwnItems(items || []);
          setOwnError(undefined);
        })
        .catch((error) => setOwnError(refusalMessage(error))),
    [],
  );

  useEffect(() => {
    getCatalogue()
      .then(setCatalogue)
      .catch((error) => setCatalogueError(refusalMessage(error)));
    loadOwnItems();
  }, [loadOwnItems]);

  const groups = groupOptions(catalogue.items);
  const canAdd = groups.length > 0;

  const voidItem = (item) => {
    if (voiding.includes(item.uuid)) return;
    if (
      !window.confirm(
        `Void ${item.name}? It will no longer be offered for new purposes.`,
      )
    )
      return;
    setVoidError(undefined);
    setVoiding((uuids) => [...uuids, item.uuid]);
    return voidOwnItem(item.uuid)
      .then(loadOwnItems)
      .catch((error) => setVoidError(refusalMessage(error)))
      .finally(() =>
        setVoiding((uuids) => uuids.filter((uuid) => uuid !== item.uuid)),
      );
  };

  return (
    <Box sx={{ boxShadow: 2, p: 3, bgcolor: "background.paper" }}>
      <Title title="Personal Data Items" />
      <Box data-section="own" sx={{ mb: 4 }}>
        <Box sx={{ display: "flex", alignItems: "center", mb: 1 }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            Your organisation's items
          </Typography>
          {canEdit && (
            <Button
              variant="contained"
              color="primary"
              startIcon={<Add />}
              disabled={!canAdd}
              onClick={() => navigate(createPath())}
            >
              New
            </Button>
          )}
        </Box>
        {canEdit && !canAdd && !catalogueError && !catalogue.unavailable && (
          <Alert severity="info" sx={{ mb: 1 }}>
            Avni's catalogue has no groups to put a new item in.
          </Alert>
        )}
        {ownError && (
          <Alert severity="error" sx={{ mb: 1 }}>
            {ownError}
          </Alert>
        )}
        {voidError && (
          <Alert severity="error" sx={{ mb: 1 }}>
            {voidError}
          </Alert>
        )}
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Group</TableCell>
                <TableCell />
                {canEdit && <TableCell />}
              </TableRow>
            </TableHead>
            <TableBody>
              {ownItems.map((item) => (
                <TableRow key={item.uuid}>
                  <TableCell>
                    <a href={`#${showPath(item.uuid)}`}>{item.name}</a>
                  </TableCell>
                  <TableCell>
                    {groupName(catalogue.items, item.groupCode)}
                  </TableCell>
                  <TableCell>
                    {item.isSensitive && (
                      <Chip label="Sensitive" size="small" color="warning" />
                    )}
                  </TableCell>
                  {canEdit && (
                    <TableCell align="right">
                      <Tooltip title="Edit">
                        <IconButton
                          aria-label="Edit"
                          onClick={() => navigate(editPath(item.uuid))}
                        >
                          <Edit />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Void">
                        <IconButton
                          aria-label="Void"
                          disabled={voiding.includes(item.uuid)}
                          onClick={() => voidItem(item)}
                        >
                          <Delete />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>
      <Box data-section="catalogue">
        <Typography variant="h6" sx={{ mb: 1 }}>
          Avni's catalogue
        </Typography>
        {catalogue.unavailable && (
          <Alert severity="info" sx={{ mb: 1 }}>
            {NO_WORDING_SET}
          </Alert>
        )}
        {catalogueError && (
          <Alert severity="error" sx={{ mb: 1 }}>
            {catalogueError}
          </Alert>
        )}
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Item</TableCell>
                <TableCell>Group</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {catalogue.items.map((item) => (
                <TableRow key={item.code}>
                  <TableCell>{item.label || item.code}</TableCell>
                  <TableCell>
                    {groupName(catalogue.items, item.group)}
                  </TableCell>
                  <TableCell>
                    {isRetired(item) && <Chip label="retired" size="small" />}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>
    </Box>
  );
};

export default PersonalDataItems;
