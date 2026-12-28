import { readableCode } from "../../common/utils/readableCode";
import { NO_LONGER_AVAILABLE } from "../../formDesigner/common/FormMappingNarrowing";

// Avni's lists from GET /web/consentTemplateSet/{uuid}/options?locale=en, as the Notice tab shows them. A retired
// option is left out of new picks, and still shown, marked, where a notice already uses it.
export const listOf = (options, name) => (options && options.lists && options.lists[name]) || [];

export const labelOf = (list, code) => {
  const option = list.find((candidate) => candidate.code === code);
  return option && option.label ? option.label : code;
};

export const shownLabel = (list, option) =>
  option.retired
    ? `${option.label || option.code} (retired${option.replacedBy ? `; use ${labelOf(list, option.replacedBy)}` : ""})`
    : option.label || option.code;

// For a single choice: every current option, plus the chosen one when it is retired or no longer in the list.
export const choicesFor = (list, chosen) => {
  const choices = list.filter((option) => !option.retired || option.code === chosen);
  if (chosen && !list.some((option) => option.code === chosen)) choices.push({ code: chosen, label: chosen, retired: false });
  return choices.map((option) => ({ code: option.code, label: shownLabel(list, option) }));
};

// For react-select: options carry {uuid: code, name: label}, so MultipleEntitySelect matches them by code.
const codeOption = (list, option) => ({ label: shownLabel(list, option), value: { uuid: option.code, name: shownLabel(list, option) } });

export const codeOptions = (list, chosenCodes = []) => {
  const options = list.filter((option) => !option.retired || chosenCodes.includes(option.code)).map((option) => codeOption(list, option));
  chosenCodes
    .filter((code) => !list.some((option) => option.code === code))
    .forEach((code) => options.push({ label: code, value: { uuid: code, name: code } }));
  return options;
};

// A group's own name, or its code in plain words when the wording has none.
export const groupNameOf = (option) => option.groupLabel || readableCode(option.group);

// The same options under their groups' names, in the order the groups first appear. Options with no group come last.
// describe gives the words shown beside an option in the menu.
export const groupedCodeOptions = (list, chosenCodes = [], describe = () => undefined) => {
  const byCode = Object.fromEntries(list.map((option) => [option.code, option]));
  const groups = [];
  const ungrouped = [];
  codeOptions(list, chosenCodes).forEach((choice) => {
    const code = choice.value.uuid;
    const option = byCode[code];
    const described = { ...choice, description: option && describe(code) };
    if (!option || !option.group) {
      ungrouped.push(described);
      return;
    }
    let group = groups.find((candidate) => candidate.code === option.group);
    if (!group) {
      group = { code: option.group, label: groupNameOf(option), options: [] };
      groups.push(group);
    }
    group.options.push(described);
  });
  if (groups.length === 0) return ungrouped;
  return ungrouped.length === 0 ? groups : [...groups, { code: "", label: "Other", options: ungrouped }];
};

export const entityOptions = (entities, chosenUuids = []) => {
  const options = entities.map((entity) => ({ label: entity.name, value: { uuid: entity.uuid, name: entity.name } }));
  chosenUuids
    .filter((uuid) => !entities.some((entity) => entity.uuid === uuid))
    .forEach((uuid) => options.push({ label: NO_LONGER_AVAILABLE, value: { uuid, name: NO_LONGER_AVAILABLE } }));
  return options;
};

export const selected = (uuids) => (uuids || []).map((uuid) => ({ uuid }));
export const pickedUuids = (picked) => picked.map((option) => option.value.uuid);
