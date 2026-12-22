import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import { HttpError } from "react-admin";
import ConsentNoticePage from "./ConsentNoticePage";
import { httpClient } from "common/utils/httpClient";
import { HOUSEHOLD, PERSON, draft } from "./fixtures";
import {
  answer,
  buttonNamed,
  choose,
  click,
  deferred,
  editor,
  field,
  live,
  routesFor,
  sent,
  summaryOf,
  tabNamed,
  viewer,
} from "./pageTestKit";

const mockNavigate = jest.fn();
let mockUserInfo;
let mockSubjectTypeUuid;

jest.mock("common/utils/httpClient", () => ({
  httpClient: { fetchJson: jest.fn() },
}));
jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useParams: () => ({ subjectTypeUuid: mockSubjectTypeUuid }),
}));
jest.mock("react-redux", () => ({
  useSelector: (selector) => selector({ app: { userInfo: mockUserInfo } }),
  useDispatch: () => jest.fn(),
}));
jest.mock("react-admin", () => ({
  ...jest.requireActual("react-admin"),
  Title: () => null,
}));
jest.mock("../../common/components/ToolTip", () => ({ ToolTip: () => null }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

const open = async () => act(async () => root.render(<ConsentNoticePage />));
const text = () => container.textContent;
const writeControls = () =>
  [...container.querySelectorAll("input, textarea, select")].filter(
    (input) =>
      input.type !== "hidden" && input.getAttribute("aria-hidden") !== "true",
  );

beforeEach(() => {
  mockUserInfo = editor;
  mockSubjectTypeUuid = PERSON;
  httpClient.fetchJson.mockReset();
  mockNavigate.mockReset();
  window.confirm = jest.fn(() => true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("ConsentNoticePage: tabs, the first draft and read-only", () => {
  it("has three tabs, the last two to come in a later release", async () => {
    answer(routesFor());
    await open();
    assert.isOk(tabNamed("Notice"));
    assert.isFalse(tabNamed("Notice").disabled);
    assert.isTrue(tabNamed("Text & translations").disabled);
    assert.isTrue(tabNamed("Preview").disabled);
    assert.include(
      text(),
      "Text & translations and Preview come in a later release",
    );
  });

  it("opens the draft when there is one", async () => {
    answer(routesFor());
    await open();
    assert.include(text(), "Person");
    assert.include(text(), "Draft");
    assert.isOk(buttonNamed("Save"));
    assert.isOk(buttonNamed("Publish"));
    assert.isUndefined(buttonNamed("Clone"));
  });

  it("with no notice yet, starts the first draft from the domain sample chosen", async () => {
    const routes = routesFor({ versions: [] });
    routes[
      `POST /web/consentNoticeVersion?subjectTypeUuid=${PERSON}&domain=HEALTH`
    ] = draft({ clonedFromUuid: null, versionOrder: 1 });
    answer(routes);
    await open();
    assert.include(text(), "No notice yet");
    assert.notInclude(text().toLowerCase(), "parent");
    const domains = [...field("Domain").querySelectorAll("option")].map(
      (option) => option.textContent,
    );
    assert.deepEqual(domains, ["Choose a domain", "Health", "Education"]);
    assert.isTrue(buttonNamed("Start").disabled);

    await choose(field("Domain"), "HEALTH");
    await click(buttonNamed("Start"));

    assert.deepEqual(sent(), [
      {
        method: "POST",
        url: `/web/consentNoticeVersion?subjectTypeUuid=${PERSON}&domain=HEALTH`,
        body: undefined,
      },
    ]);
    assert.isOk(buttonNamed("Save"));
    assert.isTrue(tabNamed("Notice").getAttribute("aria-selected") === "true");
  });

  it("starts once on a double click", async () => {
    const reply = deferred();
    const routes = routesFor({ versions: [] });
    routes[
      `POST /web/consentNoticeVersion?subjectTypeUuid=${PERSON}&domain=HEALTH`
    ] = () => reply.promise;
    answer(routes);
    await open();
    await choose(field("Domain"), "HEALTH");
    await click(buttonNamed("Start"));
    await click(buttonNamed("Start"));
    await act(async () => reply.resolve(draft()));
    assert.equal(sent().length, 1);
  });

  it("opens the draft someone else started, when the server says one already exists", async () => {
    const routes = routesFor({ versions: [] });
    routes[
      `POST /web/consentNoticeVersion?subjectTypeUuid=${PERSON}&domain=HEALTH`
    ] = () => {
      routes[`GET /web/consentNoticeVersion?subjectTypeUuid=${PERSON}`] = [
        summaryOf(draft()),
      ];
      return new HttpError(
        "A draft already exists for Person (version 2). Open it, or publish it first",
        400,
      );
    };
    answer(routes);
    await open();
    await choose(field("Domain"), "HEALTH");
    await click(buttonNamed("Start"));
    assert.isOk(buttonNamed("Save"));
    assert.include(text(), "A draft already exists for Person (version 2)");
  });

  it("shows the server's refusal to start a draft", async () => {
    const routes = routesFor({ versions: [] });
    routes[
      `POST /web/consentNoticeVersion?subjectTypeUuid=${PERSON}&domain=HEALTH`
    ] = new HttpError("You do not have privilege EditConsentNotice", 403);
    answer(routes);
    await open();
    await choose(field("Domain"), "HEALTH");
    await click(buttonNamed("Start"));
    assert.include(text(), "You do not have privilege EditConsentNotice");
  });

  it("says when Avni's notice wording isn't released on this server", async () => {
    const routes = routesFor({ versions: [] });
    routes["GET /web/consentTemplateSet/latest/options?locale=en"] =
      new HttpError("No released consent template set", 404);
    answer(routes);
    await open();
    assert.include(text(), "No released consent template set");
  });

  it("without Edit consent notice, shows the draft and lets nothing change", async () => {
    mockUserInfo = viewer;
    answer(routesFor());
    await open();
    assert.include(text(), "You do not have access to edit this notice");
    assert.isTrue(buttonNamed("Save").disabled);
    assert.isTrue(buttonNamed("Publish").disabled);
    assert.isAbove(writeControls().length, 10);
    writeControls().forEach((input) =>
      assert.isTrue(input.disabled, input.getAttribute("aria-label")),
    );
  });

  it("without Edit consent notice, cannot start a first draft", async () => {
    mockUserInfo = viewer;
    answer(routesFor({ versions: [] }));
    await open();
    assert.isTrue(field("Domain").disabled);
    assert.isTrue(buttonNamed("Start").disabled);
  });

  it("shows a live version read-only, offering Clone when there is no draft", async () => {
    answer(routesFor({ versions: [summaryOf(live())] }));
    await open();
    assert.include(
      text(),
      "Version 2026.1.0 is live. A published version can't be changed. Clone it to make a new draft.",
    );
    assert.isOk(buttonNamed("Clone"));
    assert.isUndefined(buttonNamed("Save"));
    assert.isUndefined(buttonNamed("Publish"));
    assert.isAbove(writeControls().length, 10);
    writeControls().forEach((input) =>
      assert.isTrue(input.disabled, input.getAttribute("aria-label")),
    );
  });

  it("without Edit consent notice, Clone is disabled", async () => {
    mockUserInfo = viewer;
    answer(routesFor({ versions: [summaryOf(live())] }));
    await open();
    assert.isTrue(buttonNamed("Clone").disabled);
  });

  it("goes back to the list at its full address", async () => {
    answer(routesFor());
    await open();
    await click(buttonNamed("Back to the list"));
    assert.deepEqual(mockNavigate.mock.calls, [["/appdesigner/consentNotice"]]);
  });

  it("ignores a late answer for the subject type it has moved away from", async () => {
    const slow = deferred();
    const routes = routesFor();
    routes[`GET /web/consentNoticeVersion?subjectTypeUuid=${PERSON}`] = () =>
      slow.promise;
    routes[`GET /web/consentNoticeVersion?subjectTypeUuid=${HOUSEHOLD}`] = [];
    answer(routes);
    await open();
    mockSubjectTypeUuid = HOUSEHOLD;
    await open();
    await act(async () =>
      slow.resolve([summaryOf(draft()), summaryOf(live())]),
    );
    assert.include(text(), "Household");
    assert.include(text(), "No notice yet");
    assert.isUndefined(buttonNamed("Save"));
  });
});
