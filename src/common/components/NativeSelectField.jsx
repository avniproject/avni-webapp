import { TextField } from "@mui/material";

// A drop-down built on the browser's own select. Its label always sits above the box: with an empty first option
// such as "Choose a domain", a label left inside the box is drawn on top of that option's text.
const NativeSelectField = ({ slotProps = {}, ...props }) => (
  <TextField
    select
    {...props}
    slotProps={{
      ...slotProps,
      select: { native: true, ...slotProps.select },
      inputLabel: { shrink: true, ...slotProps.inputLabel },
    }}
  />
);

export default NativeSelectField;
