import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import { MultipleEntitySelect, mapToOptions } from "./MultipleEntitySelect";

// The real ToolTip imports react-markdown and fetches its text on mount.
jest.mock("./ToolTip", () => ({
  ToolTip: () => null,
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const anc = { name: "ANC", uuid: "u1" };
const pnc = { name: "PNC", uuid: "u2" };

describe("MultipleEntitySelect", () => {
  it("turns named entities into options carrying the entity", () => {
    assert.deepEqual(mapToOptions([anc]), [
      { label: "ANC", value: { name: "ANC", uuid: "u1" } },
    ]);
  });

  it("shows the selected entities by their names", async () => {
    await act(async () =>
      root.render(
        <MultipleEntitySelect
          name="Encounter types"
          selectedEntities={[{ uuid: "u1" }]}
          options={mapToOptions([anc, pnc])}
          onChange={() => {}}
        />,
      ),
    );
    const chosen = [
      ...container.querySelectorAll(
        '[class*="multiValue"], [class*="multi-value"]',
      ),
    ].map((element) => element.textContent);
    assert.include(chosen.join(" "), "ANC");
    assert.notInclude(chosen.join(" "), "PNC");
  });

  it("can be disabled", async () => {
    await act(async () =>
      root.render(
        <MultipleEntitySelect
          name="Encounter types"
          ariaLabel="Encounter types"
          selectedEntities={[]}
          options={mapToOptions([anc])}
          onChange={() => {}}
          isDisabled={true}
        />,
      ),
    );
    const input = container.querySelector(
      'input[aria-label="Encounter types"]',
    );
    assert.isTrue(input.disabled);
  });

  it("opens its menu on the page body, above the fields around it", async () => {
    await act(async () =>
      root.render(
        <MultipleEntitySelect
          name="Encounter types"
          ariaLabel="Encounter types"
          selectedEntities={[]}
          options={mapToOptions([anc, pnc])}
          onChange={() => {}}
        />,
      ),
    );
    const input = container.querySelector(
      'input[aria-label="Encounter types"]',
    );
    await act(async () => {
      input.focus();
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      );
    });
    const option = [...document.querySelectorAll('[role="option"]')].find(
      (candidate) => candidate.textContent === "PNC",
    );
    assert.isOk(option);
    assert.isFalse(container.contains(option));
    const zIndexes = [];
    for (let e = option; e && e !== document.body; e = e.parentElement)
      zIndexes.push(window.getComputedStyle(e).zIndex);
    assert.include(zIndexes, "1500");
  });
});
