import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Title } from "react-admin";
import { Alert, Box, Button, Chip, Typography } from "@mui/material";
import { Edit } from "@mui/icons-material";
import {
  getCatalogue,
  getOwnItem,
  groupName,
  refusalMessage,
} from "./PersonalDataItemApi";
import { canEditPersonalDataItems, editPath } from "./PersonalDataItemAccess";

const PersonalDataItemShow = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const userInfo = useSelector((state) => state.app.userInfo);
  const canEdit = canEditPersonalDataItems(userInfo);
  const [item, setItem] = useState();
  const [catalogue, setCatalogue] = useState([]);
  const [error, setError] = useState();

  useEffect(() => {
    let ignore = false;
    getOwnItem(id)
      .then((result) => !ignore && setItem(result))
      .catch((e) => !ignore && setError(refusalMessage(e)));
    // Only names the group; without it the group's code is shown in plain words.
    getCatalogue()
      .then(({ items }) => !ignore && setCatalogue(items))
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [id]);

  return (
    <Box sx={{ boxShadow: 2, p: 3, bgcolor: "background.paper" }}>
      <Title title="Personal data item" />
      {error && <Alert severity="error">{error}</Alert>}
      {item && (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
          {canEdit && !item.voided && (
            <Box>
              <Button
                variant="contained"
                startIcon={<Edit />}
                onClick={() => navigate(editPath(item.uuid))}
              >
                Edit
              </Button>
            </Box>
          )}
          <Typography variant="h6">{item.name}</Typography>
          <Typography>Group: {groupName(catalogue, item.groupCode)}</Typography>
          <Box>
            {item.isSensitive ? (
              <Chip label="Sensitive" size="small" color="warning" />
            ) : (
              <Typography>Not sensitive</Typography>
            )}
          </Box>
          {item.voided && <Typography>Voided</Typography>}
        </Box>
      )}
    </Box>
  );
};

export default PersonalDataItemShow;
