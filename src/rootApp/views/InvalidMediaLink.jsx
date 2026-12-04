import { Button, Paper, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useTranslation } from "react-i18next";

const StyledPaper = styled(Paper)(({ theme }) => ({
  padding: theme.spacing(3, 2),
  margin: theme.spacing(1, 3),
  minHeight: "60vh",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: theme.spacing(3),
  textAlign: "center",
}));

export const goToHomePage = () => {
  window.history.replaceState(null, "", "/#/");
  window.location.reload();
};

const InvalidMediaLink = () => {
  const { t } = useTranslation();
  return (
    <StyledPaper elevation={2}>
      <Typography variant="h6" data-testid="invalid-media-link">
        {t("invalidMediaLink", "The given URL is invalid")}
      </Typography>
      <Button
        variant="contained"
        onClick={goToHomePage}
        data-testid="go-to-home-page"
      >
        {t("goToHomePage", "Go to home page")}
      </Button>
    </StyledPaper>
  );
};

export default InvalidMediaLink;
