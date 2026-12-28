import { Box, Typography } from "@mui/material";
import { hasMissing } from "./noticePreview";

// The sentences a choice puts in the notice, as they will be printed, or as they were when the notice is published.
// sentences are pieces from noticePreview; the
// words the choice filled in (the blank named by highlight) are marked, and words standing in for something not
// filled in yet are in square brackets.
const NoticeWillSay = ({ about, sentences, highlight, published }) => {
  const lines = (sentences || []).filter((pieces) => pieces.length > 0);
  if (lines.length === 0) return null;
  return (
    <Box
      data-notice-says={about}
      sx={{
        mt: 1,
        px: 2,
        py: 1,
        borderLeft: 3,
        borderColor: "primary.main",
        backgroundColor: "#eef5fd",
      }}
    >
      <Typography
        variant="caption"
        component="div"
        color="primary"
        sx={{ fontWeight: 700, textTransform: "uppercase" }}
      >
        {published ? "The notice says" : "The notice will say"}
      </Typography>
      {lines.map((pieces, index) => (
        <Typography key={index} data-line>
          {pieces.map((piece, at) =>
            piece.blank && piece.blank === highlight ? (
              <Box
                key={at}
                component="mark"
                sx={{ backgroundColor: "#ffe9a8", px: 0.25 }}
              >
                {piece.text}
              </Box>
            ) : (
              piece.text
            ),
          )}
        </Typography>
      ))}
      {lines.some(hasMissing) && (
        <Typography variant="body2" color="text.secondary">
          Words in [brackets] are not filled in yet.
        </Typography>
      )}
    </Box>
  );
};

export default NoticeWillSay;
