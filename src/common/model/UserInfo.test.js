import UserInfo from "./UserInfo";
import { Form, Privilege } from "openchs-models";
import { getPrivilegeType } from "../../adminApp/domain/formMapping";
import { assert } from "chai";

it("should check for all privileges", function () {
  const { EditUserGroup, EditUserConfiguration, EditLocationType, EditCatchment } = Privilege.PrivilegeType;
  const userPrivileges = [{ privilegeType: EditUserGroup }, { privilegeType: EditUserConfiguration }, { privilegeType: EditLocationType }];
  const userInfo = { privileges: userPrivileges, hasAllPrivileges: false };
  assert.equal(UserInfo.hasMultiplePrivileges(userInfo, [EditUserGroup, EditUserConfiguration]), true);
  assert.equal(UserInfo.hasMultiplePrivileges(userInfo, [EditUserGroup, EditCatchment]), false);
  assert.equal(UserInfo.hasMultiplePrivileges(userInfo, [EditUserGroup]), true);
  assert.equal(UserInfo.hasMultiplePrivileges(userInfo, [EditCatchment]), false);
});

describe("hasPrivilegeForSubjectType", () => {
  const { EditSubject } = Privilege.PrivilegeType;
  const studentUuid = "subject-type-student-uuid";
  const teacherUuid = "subject-type-teacher-uuid";

  it("returns true when the user has the privilege scoped to that subjectType uuid", () => {
    const userInfo = {
      hasAllPrivileges: false,
      privileges: [{ privilegeType: EditSubject, subjectType: { uuid: studentUuid, name: "Student" } }],
    };
    assert.equal(UserInfo.hasPrivilegeForSubjectType(userInfo, EditSubject, studentUuid), true);
  });

  it("returns false when the privilege is scoped to a different subjectType uuid", () => {
    const userInfo = {
      hasAllPrivileges: false,
      privileges: [{ privilegeType: EditSubject, subjectType: { uuid: teacherUuid, name: "Teacher" } }],
    };
    assert.equal(UserInfo.hasPrivilegeForSubjectType(userInfo, EditSubject, studentUuid), false);
  });

  it("returns true when hasAllPrivileges, regardless of scope", () => {
    const userInfo = { hasAllPrivileges: true, privileges: [] };
    assert.equal(UserInfo.hasPrivilegeForSubjectType(userInfo, EditSubject, studentUuid), true);
  });

  it("returns false when userInfo or subjectTypeUuid is missing", () => {
    assert.equal(UserInfo.hasPrivilegeForSubjectType(null, EditSubject, studentUuid), false);
    assert.equal(UserInfo.hasPrivilegeForSubjectType({ hasAllPrivileges: false, privileges: [] }, EditSubject, null), false);
  });
});

// avniproject/avni-webapp#1872 - Consent and Consent withdrawal forms belong to the subject type, so they are edited
// with Edit subject type, as on the server (FormType.java, avniproject/avni-server#1143). Edit consent notice is
// for the notice, not the forms.
describe("hasFormEditPrivilege for consent forms", () => {
  const { EditSubjectType, EditConsentNotice, EditProgram } = Privilege.PrivilegeType;

  it("lets a user with Edit subject type edit both consent forms", () => {
    const userInfo = { hasAllPrivileges: false, privileges: [{ privilegeType: EditSubjectType }] };
    assert.isTrue(UserInfo.hasFormEditPrivilege(userInfo, "Consent"));
    assert.isTrue(UserInfo.hasFormEditPrivilege(userInfo, "ConsentWithdrawal"));
  });

  it("refuses a user without Edit subject type, even with Edit consent notice", () => {
    const userInfo = {
      hasAllPrivileges: false,
      privileges: [{ privilegeType: EditConsentNotice }, { privilegeType: EditProgram }],
    };
    assert.isFalse(UserInfo.hasFormEditPrivilege(userInfo, "Consent"));
    assert.isFalse(UserInfo.hasFormEditPrivilege(userInfo, "ConsentWithdrawal"));
  });

  it("maps both form types to Edit subject type", () => {
    assert.equal(getPrivilegeType(Form.formTypes.Consent), EditSubjectType);
    assert.equal(getPrivilegeType(Form.formTypes.ConsentWithdrawal), EditSubjectType);
  });
});
