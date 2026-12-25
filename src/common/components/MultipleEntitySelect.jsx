import Select from "react-select";
import _, { map } from "lodash";
import { AvniFormLabel } from "./AvniFormLabel";

// The open menu is drawn on the page body, above MUI's app bar, dialogs and snackbars (z-index up to 1400), so the
// label of a filled text field below the select never shows through it.
export const MENU_ABOVE_FIELDS = {
  menuPortal: (base) => ({ ...base, zIndex: 1500 }),
};

// Shared by the filter screen and the consent notice screen. Entities are matched to options by uuid.
export function MultipleEntitySelect({
  name,
  placeholder,
  selectedEntities,
  options,
  onChange,
  toolTipKey,
  isDisabled,
  ariaLabel,
  width = 400,
}) {
  const selectedValues = _.intersectionWith(
    options,
    selectedEntities,
    (a, b) => {
      return a.value.uuid === b.uuid;
    },
  );
  return (
    <div style={{ width }}>
      <AvniFormLabel label={name} toolTipKey={toolTipKey} position={"top"} />
      <Select
        isMulti
        placeholder={placeholder}
        value={selectedValues}
        options={options}
        onChange={(newValue) => onChange(_.isNil(newValue) ? [] : newValue)}
        maxMenuHeight={200}
        menuPortalTarget={document.body}
        styles={MENU_ABOVE_FIELDS}
        isDisabled={isDisabled}
        aria-label={ariaLabel}
      />
    </div>
  );
}

export function mapToOptions(entities) {
  return map(entities, (entity) => ({ label: entity.name, value: entity }));
}
