import { act } from "react";
import { createRoot } from "react-dom/client";
import InvalidMediaLink, { goToHomePage } from "./InvalidMediaLink";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key, defaultValue) => defaultValue ?? key }),
}));

describe("InvalidMediaLink", () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    window.history.replaceState({}, "", "/");
  });

  it("tells the user the link is invalid and offers the home page", async () => {
    await act(async () => root.render(<InvalidMediaLink />));
    expect(
      container.querySelector('[data-testid="invalid-media-link"]').textContent,
    ).toBe("The given URL is invalid");
    expect(
      container.querySelector('[data-testid="go-to-home-page"]').textContent,
    ).toBe("Go to home page");
  });

  it("reloads the app at its start page, which opens the user's home, so Back does not return to the error", () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    window.history.replaceState({}, "", "/#/invalid-media-link");
    const lengthBefore = window.history.length;
    goToHomePage();
    expect(window.location.pathname + window.location.hash).toBe("/#/");
    expect(window.history.length).toBe(lengthBefore);
    console.error.mockRestore();
  });
});
