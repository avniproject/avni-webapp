import { act } from "react";
import { createRoot } from "react-dom/client";
import { signIn } from "aws-amplify/auth";
import CognitoSignIn, { getSignInErrorMessage } from "./CognitoSignIn";

jest.mock("aws-amplify/auth", () => ({
  signIn: jest.fn(),
}));

jest.mock("common/utils/httpClient", () => ({
  httpClient: {
    fetchJson: jest.fn(() => Promise.resolve({ json: {} })),
  },
}));

global.IS_REACT_ACT_ENVIRONMENT = true;

const fillInput = (input, value) => {
  Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  ).set.call(input, value);
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
};

describe("getSignInErrorMessage", () => {
  it("tells disabled users to contact their administrator", () => {
    const error = Object.assign(new Error("User is disabled."), {
      name: "NotAuthorizedException",
    });

    expect(getSignInErrorMessage(error)).toBe(
      "User disabled, contact administrator",
    );
  });

  it("keeps the wrong-password message for other NotAuthorizedException errors", () => {
    const error = Object.assign(new Error("Incorrect username or password."), {
      name: "NotAuthorizedException",
    });

    expect(getSignInErrorMessage(error)).toBe("Incorrect username or password");
  });

  it("preserves mappings for other Cognito errors and fallback messages", () => {
    expect(getSignInErrorMessage({ name: "UserNotConfirmedException" })).toBe(
      "Account not verified. Please check your email for verification instructions",
    );
    expect(getSignInErrorMessage({ name: "UserNotFoundException" })).toBe(
      "Username not found",
    );
    expect(
      getSignInErrorMessage({ name: "PasswordResetRequiredException" }),
    ).toBe("Password reset required. Please reset your password");
    expect(getSignInErrorMessage({ name: "InvalidParameterException" })).toBe(
      "Invalid username or password format",
    );
    expect(getSignInErrorMessage({ name: "TooManyRequestsException" })).toBe(
      "Too many failed attempts. Please try again later",
    );
    expect(getSignInErrorMessage({ name: "LimitExceededException" })).toBe(
      "Too many attempts. Please wait before trying again",
    );
    expect(
      getSignInErrorMessage({
        name: "UnknownException",
        message: "Network down",
      }),
    ).toBe("Network down");
    expect(getSignInErrorMessage({})).toBe("Login failed");
  });
});

describe("CognitoSignIn", () => {
  let container;
  let root;

  beforeEach(async () => {
    jest.clearAllMocks();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () =>
      root.render(<CognitoSignIn onSignedIn={jest.fn()} />),
    );
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  const submitCredentials = async (username, password) => {
    await act(async () => {
      fillInput(container.querySelector("#username"), username);
      fillInput(container.querySelector("#password"), password);
    });
    await act(async () => {
      container.querySelector('button[type="submit"]').click();
    });
  };

  it("shows disabled-user message on sign-in when Cognito reports User is disabled.", async () => {
    signIn.mockRejectedValue(
      Object.assign(new Error("User is disabled."), {
        name: "NotAuthorizedException",
      }),
    );

    await submitCredentials("asha@org", "ValidPass@123");

    expect(container.querySelector('[role="alert"]').textContent).toBe(
      "User disabled, contact administrator",
    );
  });

  it("shows incorrect-credentials message on sign-in for wrong password", async () => {
    signIn.mockRejectedValue(
      Object.assign(new Error("Incorrect username or password."), {
        name: "NotAuthorizedException",
      }),
    );

    await submitCredentials("asha@org", "WrongPass@123");

    expect(container.querySelector('[role="alert"]').textContent).toBe(
      "Incorrect username or password",
    );
  });
});
