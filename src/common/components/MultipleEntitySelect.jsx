import Select from "react-select";
import _, { map } from "lodash";
import { AvniFormLabel } from "./AvniFormLabel";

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
        isDisabled={isDisabled}
        aria-label={ariaLabel}
      />
    </div>
  );
}

export function mapToOptions(entities) {
  return map(entities, (entity) => ({ label: entity.name, value: entity }));
}
