// #1861: a disabled user must be told the account is disabled, not that the password is wrong.
import { signInErrorMessage, USER_DISABLED_MSG } from "./utils";

jest.mock("aws-amplify", () => ({ Amplify: { configure: jest.fn() } }));

const cognitoError = (name, message) => Object.assign(new Error(message), { name });

describe("sign-in error message", () => {
  it("tells a disabled user the account is disabled", () => {
    expect(signInErrorMessage(cognitoError("NotAuthorizedException", "User is disabled."))).toBe(USER_DISABLED_MSG);
    expect(USER_DISABLED_MSG).toBe("User disabled, contact administrator");
  });

  it("still reports a wrong password as such", () => {
    expect(signInErrorMessage(cognitoError("NotAuthorizedException", "Incorrect username or password."))).toBe(
      "Incorrect username or password",
    );
  });

  it("keeps the other messages", () => {
    expect(signInErrorMessage(cognitoError("UserNotFoundException", "User does not exist."))).toBe("Username not found");
    expect(signInErrorMessage(cognitoError("SomethingElse", "Boom"))).toBe("Boom");
    expect(signInErrorMessage(cognitoError("SomethingElse", ""))).toBe("Login failed");
  });
});
