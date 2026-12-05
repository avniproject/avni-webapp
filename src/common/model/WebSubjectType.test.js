import { assert } from "chai";
import WebSubjectType from "./WebSubjectType";
import SubjectTypeFactory from "./SubjectTypeFactory";
import { SubjectTypeType } from "../../adminApp/SubjectType/Types";

it("empty location is recommended for subject type = user", function() {
  const subjectType = SubjectTypeFactory.create({ type: SubjectTypeType.Individual });
  assert.equal(false, subjectType.allowEmptyLocation);
  WebSubjectType.updateType(subjectType, SubjectTypeType.User);
  assert.equal(true, subjectType.allowEmptyLocation);
});

it("sync by location is turned back on when a subject type stops being User", function() {
  const subjectType = SubjectTypeFactory.create({ type: SubjectTypeType.Individual });
  WebSubjectType.updateType(subjectType, SubjectTypeType.User);
  assert.equal(false, subjectType.shouldSyncByLocation);
  WebSubjectType.updateType(subjectType, SubjectTypeType.Person);
  assert.equal(true, subjectType.shouldSyncByLocation);
});

it("only a User subject type keeps sync by location off", function() {
  assert.equal(false, WebSubjectType.shouldSyncByLocation(SubjectTypeType.User, false));
  assert.equal(true, WebSubjectType.shouldSyncByLocation(SubjectTypeType.Individual, false));
  assert.equal(true, WebSubjectType.shouldSyncByLocation(SubjectTypeType.Group, undefined));
});
