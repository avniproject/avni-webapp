import { Amplify } from "aws-amplify";
import { AWS_REGION } from "../common/constants";
import _ from "lodash";

export const configureAuth = (config) => {
  Amplify.configure({
    Auth: {
      Cognito: {
        region: config.region || AWS_REGION,
        userPoolId: config.poolId,
        userPoolClientId: config.clientId,
        loginWith: { username: true },
      },
    },
  });
};

export function isDisallowedPassword(password) {
  return _.toLower(password) === "password";
}

export const DISALLOWED_PASSWORD_BLOCK_LOGIN_MSG =
  "Password change required. Please change via forgot password flow or use an admin account to reset it.\nDo not change password for customer accounts.";

export const USER_DISABLED_MSG = "User disabled, contact administrator";

// Handle specific AWS Cognito errors with user-friendly messages
export function signInErrorMessage(err) {
  // Cognito refuses a disabled user with the same NotAuthorizedException as a wrong password; only the message differs.
  if (err.name === "NotAuthorizedException" && /user is disabled/i.test(err.message || "")) {
    return USER_DISABLED_MSG;
  } else if (err.name === "NotAuthorizedException") {
    return "Incorrect username or password";
  } else if (err.name === "UserNotConfirmedException") {
    return "Account not verified. Please check your email for verification instructions";
  } else if (err.name === "UserNotFoundException") {
    return "Username not found";
  } else if (err.name === "PasswordResetRequiredException") {
    return "Password reset required. Please reset your password";
  } else if (err.name === "InvalidParameterException") {
    return "Invalid username or password format";
  } else if (err.name === "TooManyRequestsException") {
    return "Too many failed attempts. Please try again later";
  } else if (err.name === "LimitExceededException") {
    return "Too many attempts. Please wait before trying again";
  } else if (err.message) {
    return err.message;
  }
  return "Login failed";
}
