import { styled } from "@mui/material/styles";
import { Button, Grid, Typography } from "@mui/material";

const StyledButton = styled(Button)(({ theme }) => ({
  marginLeft: theme.spacing(2),
  whiteSpace: "nowrap",
}));

const StyledInput = styled("input")({
  display: "none",
});

// fileName, when given, is shown beside the buttons, so the person can see which file they chose.
const FileUpload = ({ onSelect, onUpload, canSelect, canUpload, fileName }) => {
  const onSelectWrapper = (event) => {
    const fileReader = new FileReader();
    event.target.files[0] && fileReader.readAsText(event.target.files[0]);
    const file = event.target.files[0];
    fileReader.onloadend = (event) => {
      const error = onSelect(event.target.result, file);
      error && alert(error);
    };
  };

  const handleClick = (event) => {
    event.target.value = null;
  };

  const onUploadWrapper = () => {
    onUpload();
  };

  return (
    <Grid container spacing={2} alignItems="center">
      <Grid>
        <StyledButton
          variant="contained"
          component="label"
          disabled={!canSelect}
        >
          Choose File
          <StyledInput
            type="file"
            onChange={onSelectWrapper}
            onClick={handleClick}
          />
        </StyledButton>
      </Grid>
      {fileName && (
        <Grid>
          <Typography
            variant="body2"
            title={fileName}
            sx={{ maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis" }}
          >
            {fileName}
          </Typography>
        </Grid>
      )}
      <Grid>
        <StyledButton
          variant="contained"
          color="primary"
          aria-haspopup="false"
          onClick={onUploadWrapper}
          disabled={!canUpload}
        >
          Upload
        </StyledButton>
      </Grid>
    </Grid>
  );
};

export default FileUpload;
