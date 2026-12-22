import { assert } from "chai";
import { linkOptions, linkKey, linkName } from "./linkOptions";
import { HOUSEHOLD, PERSON, operationalModules } from "./fixtures";

const names = (entities) => entities.map((entity) => entity.name);

describe("linkOptions", () => {
  it("offers only this subject type's own programmes and encounter types", () => {
    const offered = linkOptions(operationalModules(), PERSON);
    assert.equal(offered.registration.name, "Person");
    assert.deepEqual(names(offered.programs), ["Pregnancy"]);
    assert.deepEqual(names(offered.generalEncounterTypes), ["Screening"]);
    assert.deepEqual(names(offered.programEncounterTypes["pg-pregnancy"]), ["ANC"]);
    assert.notProperty(offered.programEncounterTypes, "pg-survey");

    const everything = JSON.stringify(offered);
    assert.notInclude(everything, "Survey");
    assert.notInclude(everything, "Visit");
    assert.notInclude(everything, "Household");
  });

  it("gives each target one link with all three keys, two of them empty", () => {
    const offered = linkOptions(operationalModules(), PERSON);
    assert.deepEqual(
      offered.all.map((target) => target.link),
      [
        { subjectTypeUuid: PERSON, programUuid: null, encounterTypeUuid: null },
        { subjectTypeUuid: null, programUuid: "pg-pregnancy", encounterTypeUuid: null },
        { subjectTypeUuid: null, programUuid: null, encounterTypeUuid: "et-screening" },
        { subjectTypeUuid: null, programUuid: null, encounterTypeUuid: "et-anc" },
      ],
    );
    assert.deepEqual(
      offered.all.map((target) => target.name),
      ["Registration: Person", "Programme: Pregnancy", "Encounter: Screening", "Encounter: ANC (Pregnancy)"],
    );
  });

  it("offers Household nothing of Person's", () => {
    const offered = linkOptions(operationalModules(), HOUSEHOLD);
    assert.deepEqual(
      offered.all.map((target) => target.name),
      ["Registration: Household", "Programme: Survey", "Encounter: Visit"],
    );
  });

  it("offers nothing for a subject type it doesn't know", () => {
    assert.deepEqual(linkOptions(operationalModules(), "st-unknown").all, []);
    assert.deepEqual(linkOptions(undefined, PERSON).all, []);
  });

  it("keys and names a saved link, even one no longer offered", () => {
    const offered = linkOptions(operationalModules(), PERSON);
    const link = { subjectTypeUuid: null, programUuid: "pg-pregnancy", encounterTypeUuid: null };
    assert.equal(linkKey(link), "program:pg-pregnancy");
    assert.equal(linkName(offered, link), "Programme: Pregnancy");
    assert.equal(linkName(offered, { subjectTypeUuid: null, programUuid: "pg-survey", encounterTypeUuid: null }), "No longer available");
  });
});
