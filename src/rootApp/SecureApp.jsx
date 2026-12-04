import { useEffect, useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import _ from "lodash";
import "./SecureApp.css";
import "@aws-amplify/ui-react/styles.css";
import App from "./App";
import { Authenticator } from "@aws-amplify/ui-react";
import CognitoSignIn from "./CognitoSignIn";
import { httpClient } from "../common/utils/httpClient";
import IdpDetails from "./security/IdpDetails.ts";
import KeycloakSignInView from "./views/KeycloakSignInView";
import { setAuthSession } from "./ducks";
import BaseAuthSession from "./security/BaseAuthSession";
import ChooseIdpView from "./ChooseIdpView";
import KeycloakWebClient from "./security/KeycloakWebClient";
import {
  markFollowed,
  navigateTo,
  redirectTargetAfterSignIn,
  removeRedirectUrlParam,
} from "./safeRedirect";

function SecureApp() {
  const dispatch = useDispatch();
  const authSession = useSelector((state) => state.app?.authSession);

  useEffect(() => {
    if (KeycloakWebClient.isAuthenticatedWithKeycloak()) {
      dispatch(
        setAuthSession(
          BaseAuthSession.AuthStates.SignedIn,
          null,
          IdpDetails.keycloak,
        ),
      );
    }
  }, [dispatch]);

  const hasSignedIn = () => {
    return (
      _.get(authSession, "authState") === BaseAuthSession.AuthStates.SignedIn
    );
  };

  const signedIn = hasSignedIn();
  const redirect = useRef(null);
  if (!signedIn) redirect.current = null;
  else if (redirect.current === null)
    redirect.current = { target: redirectTargetAfterSignIn() };
  const [isRedirectAbandoned, setRedirectAbandoned] = useState(false);
  const shouldFollowRedirect =
    signedIn && !isRedirectAbandoned && !_.isEmpty(redirect.current.target);

  useEffect(() => {
    if (!signedIn) return;
    if (!shouldFollowRedirect) {
      removeRedirectUrlParam();
      return;
    }
    let isCancelled = false;
    const target = redirect.current.target;
    httpClient
      .fetchJson("/ping")
      .then(() => {
        if (isCancelled) return;
        markFollowed(target);
        navigateTo(target);
      })
      .catch(() => {
        if (!isCancelled) setRedirectAbandoned(true);
      });
    return () => {
      isCancelled = true;
    };
  }, [signedIn, shouldFollowRedirect]);

  if (shouldFollowRedirect) return null;

  if (hasSignedIn()) return <App />;

  const idpType = httpClient.idp.idpType;

  if (idpType === IdpDetails.cognito) {
    return (
      <div className="centerContainer">
        <Authenticator.Provider>
          <CognitoSignIn
            onSignedIn={(user) =>
              dispatch(
                setAuthSession(
                  BaseAuthSession.AuthStates.SignedIn,
                  user,
                  IdpDetails.cognito,
                ),
              )
            }
          />
        </Authenticator.Provider>
      </div>
    );
  }

  if (idpType === IdpDetails.keycloak) return <KeycloakSignInView />;
  else return <ChooseIdpView onIdpChosen={() => {}} />;
}

export default SecureApp;
