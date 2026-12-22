import {
  NO_LONGER_AVAILABLE,
  generalEncounterTypesForSubjectType,
  programEncounterTypesForProgram,
  programsForSubjectType,
} from "../../formDesigner/common/FormMappingNarrowing";

// A purpose links to the forms it covers: the subject type's registration, its programmes and its encounter types,
// narrowed by the organisation's form mappings exactly as the form settings screen narrows them. Each link carries
// all three keys, two of them null, as the server reads them (avni-server#1140).
const registrationLink = (uuid) => ({ subjectTypeUuid: uuid, programUuid: null, encounterTypeUuid: null });
const programLink = (uuid) => ({ subjectTypeUuid: null, programUuid: uuid, encounterTypeUuid: null });
const encounterTypeLink = (uuid) => ({ subjectTypeUuid: null, programUuid: null, encounterTypeUuid: uuid });

export const linkKey = (link) =>
  link.subjectTypeUuid
    ? `subjectType:${link.subjectTypeUuid}`
    : link.programUuid
      ? `program:${link.programUuid}`
      : `encounterType:${link.encounterTypeUuid}`;

export const linkOptions = (operationalModules, subjectTypeUuid) => {
  const { subjectTypes = [], programs = [], encounterTypes = [], formMappings = [] } = operationalModules || {};
  const subjectType = subjectTypes.find((candidate) => candidate.uuid === subjectTypeUuid);
  if (!subjectType) return { registration: undefined, programs: [], generalEncounterTypes: [], programEncounterTypes: {}, all: [] };

  const ownPrograms = programsForSubjectType(programs, formMappings, subjectTypeUuid);
  const general = generalEncounterTypesForSubjectType(encounterTypes, formMappings, subjectTypeUuid);
  const programEncounterTypes = Object.fromEntries(
    ownPrograms.map((program) => [
      program.uuid,
      programEncounterTypesForProgram(encounterTypes, formMappings, subjectTypeUuid, program.uuid),
    ]),
  );

  // One target per encounter type: a link names the encounter type, not the programme it was reached through.
  const all = [{ link: registrationLink(subjectType.uuid), name: `Registration: ${subjectType.name}` }];
  ownPrograms.forEach((program) => all.push({ link: programLink(program.uuid), name: `Programme: ${program.name}` }));
  const seen = new Set();
  general.forEach((encounterType) => {
    seen.add(encounterType.uuid);
    all.push({ link: encounterTypeLink(encounterType.uuid), name: `Encounter: ${encounterType.name}` });
  });
  ownPrograms.forEach((program) =>
    programEncounterTypes[program.uuid].forEach((encounterType) => {
      if (seen.has(encounterType.uuid)) return;
      seen.add(encounterType.uuid);
      all.push({
        link: encounterTypeLink(encounterType.uuid),
        name: `Encounter: ${encounterType.name} (${program.name})`,
      });
    }),
  );
  all.forEach((target) => (target.uuid = linkKey(target.link)));

  return { registration: subjectType, programs: ownPrograms, generalEncounterTypes: general, programEncounterTypes, all };
};

export const linkName = (offered, link) => {
  const target = offered.all.find((candidate) => candidate.uuid === linkKey(link));
  return target ? target.name : NO_LONGER_AVAILABLE;
};

export const isOffered = (offered, link) => offered.all.some((candidate) => candidate.uuid === linkKey(link));
