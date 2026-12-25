import { Box, Button } from "@mui/material";

// The pair of buttons that open or close every section of a long page at once.
const ExpandCollapseAll = ({ onExpand, onCollapse }) => (
  <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 1 }}>
    <Button size="small" onClick={onExpand}>
      Expand all
    </Button>
    <Button size="small" onClick={onCollapse}>
      Collapse all
    </Button>
  </Box>
);

export default ExpandCollapseAll;
