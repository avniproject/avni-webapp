import { act } from "react";
import { createRoot } from "react-dom/client";
import SecureApp from "./SecureApp";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const mockFetchJson = jest.fn(() => Promise.resolve({}));
const mockNavigateTo = jest.fn();
const mockState = { app: { authSession: {} } };

jest.mock("common/utils/httpClient", () => ({
  httpClient: {
    fetchJson: (...args) => mockFetchJson(...args),
    idp: { idpType: "cognito" },
  },
}));
jest.mock("react-redux", () => ({
  useSelector: (selector) => selector(mockState),
  useDispatch: () => jest.fn(),
}));
jest.mock("@aws-amplify/ui-react", () => ({
  Authenticator: { Provider: ({ children }) => children },
}));
jest.mock("./App", () => () => <div data-testid="app" />);
jest.mock("./CognitoSignIn", () => () => <div data-testid="sign-in" />);
jest.mock("./views/KeycloakSignInView", () => () => null);
jest.mock("./ChooseIdpView", () => () => null);
jest.mock("./security/KeycloakWebClient", () => ({
  isAuthenticatedWithKeycloak: () => false,
}));
jest.mock("./safeRedirect", () => ({
  ...jest.requireActual("./safeRedirect"),
  navigateTo: (...args) => mockNavigateTo(...args),
}));
jest.mock("./ducks", () => ({ setAuthSession: jest.fn() }));
jest.mock("./security/IdpDetails.ts", () => ({
  cognito: "cognito",
  keycloak: "keycloak",
}));

const signedIn = { authState: "signedIn" };
const signedOut = {};
let root;
let container;

const visit = (redirectUrl) =>
  window.history.replaceState(
    {},
    "",
    `/?redirect_url=${encodeURIComponent(redirectUrl)}#/home`,
  );

const renderAs = async (authSession) => {
  mockState.app.authSession = authSession;
  await act(async () => root.render(<SecureApp />));
};

const opened = () => mockNavigateTo.mock.calls.map((call) => call[0]);
const shows = (testId) =>
  container.querySelector(`[data-testid="${testId}"]`) !== null;
const address = () =>
  window.location.pathname + window.location.search + window.location.hash;

describe("SecureApp redirect_url after sign in", () => {
  beforeEach(() => {
    sessionStorage.clear();
    mockFetchJson.mockReset();
    mockFetchJson.mockImplementation(() => Promise.resolve({}));
    mockNavigateTo.mockClear();
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    window.history.replaceState({}, "", "/");
  });

  it("opens the media link the server asked to return to, once, after /ping", async () => {
    visit("/web/media?url=abc");
    await renderAs(signedOut);
    expect(shows("sign-in")).toBe(true);
    expect(opened()).toEqual([]);

    await renderAs(signedIn);
    await renderAs(signedIn);
    expect(mockFetchJson).toHaveBeenCalledTimes(1);
    expect(mockFetchJson).toHaveBeenCalledWith("/ping");
    expect(opened()).toEqual(["/web/media?url=abc"]);
  });

  it.each([
    "https://prod-user-media.s3.ap-south-1.amazonaws.com/org_name/file_name.png",
    "https://evil.example/",
  ])("opens %s only through the server's media check", async (redirectUrl) => {
    visit(redirectUrl);
    await renderAs(signedIn);
    expect(opened()).toEqual([
      `/web/media?url=${encodeURIComponent(redirectUrl)}`,
    ]);
  });

  it.each([
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "/open",
  ])(
    "does not follow %s, shows the app and clears it from the address",
    async (redirectUrl) => {
      visit(redirectUrl);
      await renderAs(signedIn);
      expect(opened()).toEqual([]);
      expect(shows("app")).toBe(true);
      expect(address()).toBe("/#/home");
    },
  );

  it("does not follow the same link again when the server sends the user straight back", async () => {
    visit("/web/media?url=abc");
    await renderAs(signedIn);
    expect(opened()).toEqual(["/web/media?url=abc"]);

    act(() => root.unmount());
    root = createRoot(container);
    visit("/web/media?url=abc");
    await renderAs(signedIn);
    expect(opened()).toEqual(["/web/media?url=abc"]);
    expect(shows("app")).toBe(true);
    expect(address()).toBe("/#/home");
  });

  it("does not follow again when the server bounces back the decoded media link", async () => {
    visit("/web/media?url=https%3A%2F%2Fs3.example%2Forg%2Fa.jpg");
    await renderAs(signedIn);
    expect(opened()).toHaveLength(1);

    act(() => root.unmount());
    root = createRoot(container);
    visit("/web/media?url=https://s3.example/org/a.jpg");
    await renderAs(signedIn);
    expect(opened()).toHaveLength(1);
    expect(shows("app")).toBe(true);
  });

  it("shows the app and clears the link when /ping fails", async () => {
    mockFetchJson.mockImplementation(() =>
      Promise.reject(new Error("offline")),
    );
    visit("/web/media?url=abc");
    await renderAs(signedIn);
    expect(opened()).toEqual([]);
    expect(shows("app")).toBe(true);
    expect(address()).toBe("/#/home");
  });

  it("does not navigate when the user signs out before /ping answers", async () => {
    let answerPing;
    mockFetchJson.mockImplementation(
      () => new Promise((resolve) => (answerPing = resolve)),
    );
    visit("/web/media?url=abc");
    await renderAs(signedIn);
    await renderAs(signedOut);
    await act(async () => answerPing({}));
    expect(opened()).toEqual([]);
    expect(shows("sign-in")).toBe(true);
  });
});
