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

  describe("with options under headings", () => {
    const grouped = [
      { label: "Clinic", options: mapToOptions([anc]) },
      {
        label: "Home",
        options: [
          { ...mapToOptions([pnc])[0], description: "A visit after birth." },
        ],
      },
    ];
    const show = async (props) =>
      act(async () =>
        root.render(
          <MultipleEntitySelect
            name="Encounter types"
            ariaLabel="Encounter types"
            helpText="Pick the visits."
            options={grouped}
            onChange={() => {}}
            {...props}
          />,
        ),
      );
    const openMenu = async () =>
      act(async () => {
        const input = container.querySelector(
          'input[aria-label="Encounter types"]',
        );
        input.focus();
        input.dispatchEvent(
          new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
        );
      });

    it("shows the headings, and each option's description beside it", async () => {
      await show({ selectedEntities: [] });
      assert.include(container.textContent, "Pick the visits.");
      await openMenu();
      const menu = document.querySelector('[role="listbox"]');
      assert.equal(menu.textContent, "ClinicANCHomePNCA visit after birth.");
    });

    it("finds the selected entities under any heading, without their descriptions", async () => {
      await show({ selectedEntities: [{ uuid: "u2" }] });
      assert.include(container.textContent, "PNC");
      assert.notInclude(container.textContent, "A visit after birth.");
    });

    it("keeps the picked order when asked to, else the order of the options", async () => {
      const selectedEntities = [{ uuid: "u2" }, { uuid: "u1" }];
      const chips = () =>
        [...container.querySelectorAll('[aria-label^="Remove "]')].map((e) =>
          e.getAttribute("aria-label"),
        );
      await show({ selectedEntities });
      assert.deepEqual(chips(), ["Remove ANC", "Remove PNC"]);
      await show({ selectedEntities, keepPickedOrder: true });
      assert.deepEqual(chips(), ["Remove PNC", "Remove ANC"]);
    });
  });
});
