import Select from "react-select";
import _, { map } from "lodash";
import { Box, Typography } from "@mui/material";
import { AvniFormLabel } from "./AvniFormLabel";

// The open menu is drawn on the page body, above MUI's app bar, dialogs and snackbars (z-index up to 1400), so the
// label of a filled text field below the select never shows through it.
export const MENU_ABOVE_FIELDS = {
  menuPortal: (base) => ({ ...base, zIndex: 1500 }),
};

// Options under headings: each heading in blue, its options set in from it.
const GROUPED = {
  ...MENU_ABOVE_FIELDS,
  groupHeading: (base) => ({ ...base, color: "#1976d2", fontWeight: 700 }),
  option: (base) => ({ ...base, paddingLeft: 24 }),
};

// An option's description shows beside it in the menu only; once picked, its label is enough.
const withDescription = (option, { context }) =>
  context === "menu" && option.description ? (
    <>
      {option.label}
      <Box component="span" sx={{ ml: 1.5, fontSize: "0.875em", opacity: 0.7 }}>
        {option.description}
      </Box>
    </>
  ) : (
    option.label
  );

const isGroup = (option) => Array.isArray(option.options);

// Shared by the filter screen and the consent notice screen. Entities are matched to options by uuid. Options may be
// under headings ({label, options}), and may carry a description. keepPickedOrder shows the chosen ones in the order
// of selectedEntities, for lists whose order matters; without it they follow the options.
export function MultipleEntitySelect({
  name,
  helpText,
  placeholder,
  selectedEntities,
  options,
  onChange,
  toolTipKey,
  isDisabled,
  ariaLabel,
  width = 400,
  keepPickedOrder = false,
}) {
  const grouped = _.some(options, isGroup);
  const choices = _.flatMap(options, (option) =>
    isGroup(option) ? option.options : [option],
  );
  const selectedValues = _.intersectionWith(
    choices,
    selectedEntities,
    (a, b) => {
      return a.value.uuid === b.uuid;
    },
  );
  const shown = keepPickedOrder
    ? _.sortBy(selectedValues, (option) =>
        _.findIndex(selectedEntities, { uuid: option.value.uuid }),
      )
    : selectedValues;
  return (
    <div style={{ width }}>
      <AvniFormLabel label={name} toolTipKey={toolTipKey} position={"top"} />
      {helpText && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
          {helpText}
        </Typography>
      )}
      <Select
        isMulti
        placeholder={placeholder}
        value={shown}
        options={options}
        onChange={(newValue) => onChange(_.isNil(newValue) ? [] : newValue)}
        maxMenuHeight={grouped ? 320 : 200}
        menuPortalTarget={document.body}
        styles={grouped ? GROUPED : MENU_ABOVE_FIELDS}
        formatOptionLabel={withDescription}
        isDisabled={isDisabled}
        aria-label={ariaLabel}
      />
    </div>
  );
}

export function mapToOptions(entities) {
  return map(entities, (entity) => ({ label: entity.name, value: entity }));
}
