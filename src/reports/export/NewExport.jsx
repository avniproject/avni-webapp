import { styled } from "@mui/material/styles";
import { Typography, Grid, Button, Paper, Box } from "@mui/material";
import { useSelector, useDispatch } from "react-redux";
import ScreenWithAppBar from "../../common/components/ScreenWithAppBar";
import { getOperationalModules, getUploadStatuses } from "../reducers";
import JobStatus from "../components/export/JobStatus";
import { DocumentationContainer } from "../../common/components/DocumentationContainer";
import { reportSideBarOptions } from "../Common";
import { ExportRequestBody } from "../components/export/ExportRequestBody";
import api from "../api";
import { Privilege } from "openchs-models";
import UserInfo from "../../common/model/UserInfo";
import { useTranslation } from "react-i18next";
import { useState, useEffect, useRef } from "react";
import exportRequest from "./ExportV2ReferenceRequest.json";

const StyledButton = styled(Button)({
  color: "#3f51b5",
});

const StyledTypography = styled(Typography)(({ theme }) => ({
  fontSize: "20px",
  fontWeight: "500",
  marginLeft: theme.spacing(1.25), // 10px
  marginBottom: theme.spacing(1.25), // 10px
}));

const StyledPaper = styled(Paper)(({ theme }) => ({
  marginBottom: theme.spacing(12.5), // 100px
}));

const NewExport = () => {
  const dispatch = useDispatch();
  const operationalModules = useSelector(
    (state) => state.reports.operationalModules,
  );
  const exportJobStatuses = useSelector(
    (state) => state.reports.exportJobStatuses,
  );
  const userInfo = useSelector((state) => state.app.userInfo);
  const { t } = useTranslation();
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [exportQueued, setExportQueued] = useState(false);

  useEffect(() => {
    dispatch(getOperationalModules());
  }, [dispatch]);

  const [customRequest, setCustomRequest] = useState(undefined);

  function safeParseCustomRequestJson() {
    try {
      return JSON.parse(customRequest);
    } catch (error) {
      alert(error);
      return null;
    }
  }

  const onStartExportHandler = async () => {
    if (submittingRef.current) return;
    const parsedJsonRequest = safeParseCustomRequestJson();
    if (!parsedJsonRequest) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setExportQueued(false);

    try {
      const [, error] = await api.startExportV2Job(parsedJsonRequest);
      if (error === null) {
        setExportQueued(true);
        setTimeout(() => dispatch(getUploadStatuses(0)), 1000);
      } else {
        alert(error || "Unable to queue export");
      }
    } catch (error) {
      alert(error.message || "Unable to queue export");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const allowReportGeneration = UserInfo.hasPrivilege(
    userInfo,
    Privilege.PrivilegeType.Analytics,
  );

  return (
    <ScreenWithAppBar
      appbarTitle={`New Longitudinal Export`}
      enableLeftMenuButton={true}
      sidebarOptions={reportSideBarOptions}
    >
      {operationalModules && (
        <div>
          <Box
            sx={{
              border: 1,
              mb: 2,
              borderColor: "#ddd",
              p: 2,
            }}
          >
            <DocumentationContainer filename={"Report.md"}>
              {allowReportGeneration && (
                <ExportRequestBody
                  dispatch={setCustomRequest}
                  customRequest={customRequest}
                  exportRequest={exportRequest}
                />
              )}
              {allowReportGeneration && (
                <Grid
                  container
                  direction="row"
                  sx={{ justifyContent: "flex-start", alignItems: "baseline" }}
                >
                  <StyledButton
                    variant="contained"
                    color="primary"
                    aria-haspopup="false"
                    onClick={onStartExportHandler}
                    disabled={!customRequest || isSubmitting}
                  >
                    {isSubmitting ? "Submitting..." : "Generate Export"}
                  </StyledButton>
                  <StyledTypography component="span">
                    {t("newLongitudinalExportWarningMessage")}
                  </StyledTypography>
                </Grid>
              )}
              {exportQueued && (
                <Typography role="status" color="success.main">
                  Export queued successfully.
                </Typography>
              )}
            </DocumentationContainer>
          </Box>
          <Grid>
            <StyledPaper>
              <JobStatus
                exportJobStatuses={exportJobStatuses}
                operationalModules={operationalModules}
              />
            </StyledPaper>
          </Grid>
        </div>
      )}
    </ScreenWithAppBar>
  );
};

export default NewExport;
