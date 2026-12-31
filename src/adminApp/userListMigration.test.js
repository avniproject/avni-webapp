jest.mock("react-markdown", () => () => null);
jest.mock("rehype-raw", () => () => null);
jest.mock("rehype-sanitize", () => () => null);
jest.mock("../common/components/DocumentationContainer", () => ({
  DocumentationContainer: ({ children }) => children,
}));

import { formatUsersCsv, getUserGroupNames, getUserStatus } from "./user";
import { userDatabaseChoices, userStatusChoices, UserFilter, UserListFilter } from "./UserHelper";

describe("UserList migration helpers and export", () => {
  it("resolves user status from server field with fallback to voided/disabled flags", () => {
    expect(getUserStatus({ status: "Disabled" })).toBe("Disabled");
    expect(getUserStatus({ voided: true })).toBe("Deleted");
    expect(getUserStatus({ voided: false, disabledInCognito: true })).toBe("Disabled");
    expect(getUserStatus({ voided: false, disabledInCognito: false })).toBe("Active");
  });

  it("extracts active group names and ignores voided or empty entries", () => {
    expect(
      getUserGroupNames({
        userGroups: [{ groupName: "CHWs", voided: false }, { groupName: "OldGroup", voided: true }, null, { groupName: "Supervisors" }],
      }),
    ).toEqual(["CHWs", "Supervisors"]);
    expect(getUserGroupNames({})).toEqual([]);
  });

  it("formats users CSV with all migration columns and escaped group names", () => {
    const csv = formatUsersCsv([
      {
        username: "asha1@jss",
        name: "Asha Devi",
        catchmentName: "Block A",
        email: "asha1@jss.org",
        phoneNumber: "9876543210",
        userGroups: [
          { groupName: "Field Workers", voided: false },
          { groupName: "Maternal Health", voided: false },
          { groupName: "Removed", voided: true },
        ],
        status: "Active",
        lastSyncTime: "2026-12-20T10:15:00.000Z",
        appVersion: "11.4.0",
        database: "SQLite",
      },
      {
        username: "asha2@jss",
        name: "Meena, Bai",
        catchmentName: null,
        email: "asha2@jss.org",
        phoneNumber: "9876543211",
        userGroups: [],
        voided: false,
        disabledInCognito: true,
        lastSyncTime: null,
        appVersion: null,
        database: null,
      },
      {
        username: "asha3@jss",
        name: "Sita Devi",
        catchmentName: null,
        email: "asha3@jss.org",
        phoneNumber: "9876543212",
        userGroups: [],
        status: "Active",
        lastSyncTime: "2026-12-10T08:00:00.000Z",
        appVersion: "10.9.0",
        database: null,
      },
    ]);

    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "Login ID,Name of the Person,Catchment,Email Address,Phone Number,User Groups,Status,Last sync,App version,Database",
    );
    expect(lines[1]).toBe(
      'asha1@jss,Asha Devi,Block A,asha1@jss.org,9876543210,"Field Workers, Maternal Health",Active,2026-12-20T10:15:00.000Z,11.4.0,SQLite',
    );
    expect(lines[2]).toBe('asha2@jss,"Meena, Bai",,asha2@jss.org,9876543211,,Disabled,,,Never synced');
    expect(lines[3]).toBe("asha3@jss,Sita Devi,,asha3@jss.org,9876543212,,Active,2026-12-10T08:00:00.000Z,10.9.0,old");
  });

  it("keeps UserFilter unchanged while adding status and migration filters to UserListFilter", () => {
    const baseSources = UserFilter.map((el) => el.props.source);
    const listSources = UserListFilter.map((el) => el.props.source);

    expect(baseSources).toEqual(["username", "name", "email", "phoneNumber"]);
    expect(listSources).toEqual([
      "username",
      "name",
      "email",
      "phoneNumber",
      "status",
      "database",
      "lastSyncWithinDays",
      "lastSyncOlderThanDays",
    ]);
    expect(userStatusChoices.map((c) => c.id)).toEqual(["ACTIVE", "DISABLED", "DELETED"]);
    expect(userDatabaseChoices.map((c) => c.id)).toEqual(["SQLITE", "OLD", "NEVER_SYNCED"]);
  });
});
