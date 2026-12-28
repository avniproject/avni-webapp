import { act } from "react";
import { createRoot } from "react-dom/client";
import { assert } from "chai";
import { HttpError } from "react-admin";
import ConsentNoticePage from "./ConsentNoticePage";
import { httpClient } from "common/utils/httpClient";
import { HOUSEHOLD, PERSON, VILLAGE, draft } from "./fixtures";
import {
  answer,
  buttonNamed,
  choose,
  click,
  deferred,
  editor,
  field,
  live,
  noChanges,
  routesFor,
  sent,
  summaryOf,
  tabNamed,
  typeInto,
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
    // The label sits above the box, not on top of "Choose a domain".
    assert.equal(
      [...document.body.querySelectorAll("label")]
        .find((label) => label.textContent.trim() === "Domain")
        .getAttribute("data-shrink"),
      "true",
    );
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

describe("ConsentNoticePage: a subject type that can't carry consent", () => {
  it("says why in place of the editor", async () => {
    const routes = routesFor({ versions: [] });
    routes[`GET /web/consentNoticeVersion?subjectTypeUuid=${VILLAGE}`] = [];
    answer(routes);
    mockSubjectTypeUuid = VILLAGE;
    await open();
    assert.include(
      text(),
      "Village is a Group subject type. Consent notices are only for Person and Individual subject types.",
    );
    assert.notInclude(text(), "No notice yet");
    assert.isNull(container.querySelector('select[aria-label="Domain"]'));
  });
});

describe("ConsentNoticePage: saving the whole notice", () => {
  const PUT = "PUT /web/consentNoticeVersion/v2";
  const savedReply = (body) => ({
    ...body,
    version: body.version + 1,
    warnings: [],
  });
  const purposeBox = (uuid) =>
    container.querySelector(`[data-purpose="${uuid}"]`);

  it("sends every purpose, recipient and field, with the version it was read at", async () => {
    const routes = routesFor();
    routes[PUT] = savedReply;
    answer(routes);
    await open();
    assert.isTrue(buttonNamed("Save").disabled);
    await typeInto(field("Purpose 1 name"), "Screening");
    await click(buttonNamed("Save"));
    const { warnings, ...whole } = draft();
    assert.deepEqual(sent(), [
      {
        method: "PUT",
        url: "/web/consentNoticeVersion/v2",
        body: {
          ...whole,
          purposes: [{ ...whole.purposes[0], name: "Screening" }],
        },
      },
    ]);
  });

  it("ignores a save answer that arrives after the page moved to another subject type", async () => {
    const reply = deferred();
    const routes = routesFor();
    routes[PUT] = () => reply.promise;
    routes[`GET /web/consentNoticeVersion?subjectTypeUuid=${HOUSEHOLD}`] = [];
    answer(routes);
    await open();
    await typeInto(field("Purpose 1 name"), "Screening");
    await click(buttonNamed("Save"));
    mockSubjectTypeUuid = HOUSEHOLD;
    await open();
    await act(async () => reply.resolve(savedReply(draft())));
    assert.include(text(), "No notice yet");
    assert.isUndefined(buttonNamed("Save"));
  });

  it("clears the publish blockers when the subject type changes", async () => {
    const routes = routesFor({ theContact: null });
    routes[`GET /web/consentNoticeVersion?subjectTypeUuid=${HOUSEHOLD}`] = [];
    answer(routes);
    await open();
    await click(buttonNamed("Publish"));
    assert.include(text(), "can't be published yet");
    mockSubjectTypeUuid = HOUSEHOLD;
    await open();
    assert.notInclude(text(), "can't be published yet");
  });

  it("always sends the always-on withdrawal channel it shows ticked", async () => {
    const routes = routesFor({
      trees: { v2: draft({ withdrawalChannels: ["PHONE"] }) },
    });
    routes[PUT] = savedReply;
    answer(routes);
    await open();
    await typeInto(field("Purpose 1 name"), "Screening");
    await click(buttonNamed("Save"));
    assert.deepEqual(sent()[0].body.withdrawalChannels, [
      "FIELD_WORKER",
      "PHONE",
    ]);
  });

  it("keeps the saved notice, so the next save sends the new version", async () => {
    const routes = routesFor();
    routes[PUT] = savedReply;
    answer(routes);
    await open();
    await typeInto(field("Purpose 1 name"), "Screening");
    await click(buttonNamed("Save"));
    assert.isTrue(buttonNamed("Save").disabled);
    await typeInto(field("Purpose 1 name"), "Screening again");
    await click(buttonNamed("Save"));
    assert.deepEqual(
      sent().map((call) => call.body.version),
      [3, 4],
    );
  });

  it("saves once on a double click", async () => {
    const reply = deferred();
    const routes = routesFor();
    routes[PUT] = () => reply.promise;
    answer(routes);
    await open();
    await typeInto(field("Purpose 1 name"), "Screening");
    await click(buttonNamed("Save"));
    await click(buttonNamed("Save"));
    await act(async () => reply.resolve(savedReply({ ...draft(), name: "x" })));
    assert.equal(sent().length, 1);
  });

  it("disables Publish while there are unsaved edits", async () => {
    answer(routesFor());
    await open();
    assert.isFalse(buttonNamed("Publish").disabled);
    await typeInto(field("Purpose 1 name"), "Screening");
    assert.isTrue(buttonNamed("Publish").disabled);
    assert.include(text(), "Save before publishing");
  });

  it("shows each problem of a refused save next to the item it is about, and keeps the edits", async () => {
    const routes = routesFor();
    routes[PUT] = new HttpError(
      'The notice can\'t be saved: Purpose "Screening and early detection": the detail is longer than 160 characters; Reply days must be from 1 to 90',
      400,
      {
        message: "The notice can't be saved",
        problems: [
          {
            elementType: "purpose",
            elementUuid: "p1",
            field: "detail",
            message: "The detail is longer than 160 characters",
          },
          {
            elementType: "recipient",
            elementUuid: "r1",
            field: "names",
            message: "Name the recipient",
          },
          {
            elementType: "notice",
            elementUuid: null,
            field: "replyDays",
            message: "Reply days must be from 1 to 90",
          },
          {
            elementType: "notice",
            elementUuid: null,
            field: "headingCode",
            message: "Heading isn't in Avni's wording set",
          },
        ],
      },
    );
    answer(routes);
    await open();
    await typeInto(field("Purpose 1 name"), "Screening");
    await click(buttonNamed("Save"));
    assert.include(
      purposeBox("p1").textContent,
      "The detail is longer than 160 characters",
    );
    assert.include(
      container.querySelector('[data-recipient="r1"]').textContent,
      "Name the recipient",
    );
    assert.include(
      container.querySelector('[data-notice-field="replyDays"]').textContent,
      "Reply days must be from 1 to 90",
    );
    assert.include(
      container.querySelector('[data-notice-field="other"]').textContent,
      "Heading isn't in Avni's wording set",
    );
    assert.include(
      text(),
      "The notice wasn't saved. Each problem is shown next to its item.",
    );
    assert.equal(field("Purpose 1 name").value, "Screening");
    assert.isFalse(buttonNamed("Save").disabled);
  });

  it("shows any other refusal at the top", async () => {
    const routes = routesFor();
    routes[PUT] = new HttpError(
      "Version 2026.1.0 is published and can't be changed. Clone it to make a new draft",
      400,
      {
        message:
          "Version 2026.1.0 is published and can't be changed. Clone it to make a new draft",
      },
    );
    answer(routes);
    await open();
    await typeInto(field("Purpose 1 name"), "Screening");
    await click(buttonNamed("Save"));
    assert.include(
      text(),
      "Version 2026.1.0 is published and can't be changed. Clone it to make a new draft",
    );
  });

  it("offers Reload when someone else changed the notice, and reloading drops the edits", async () => {
    const routes = routesFor();
    routes[PUT] = new HttpError(
      "This notice was changed by someone else since you opened it. Reload it and make your change again",
      400,
    );
    answer(routes);
    await open();
    await typeInto(field("Purpose 1 name"), "Screening");
    await click(buttonNamed("Save"));
    assert.include(
      text(),
      "This notice was changed by someone else since you opened it",
    );
    assert.include(text(), "Reloading loses what you typed.");
    routes["GET /web/consentNoticeVersion/v2"] = draft({
      version: 5,
      purposes: [{ ...draft().purposes[0], name: "Their name" }],
    });
    await click(buttonNamed("Reload"));
    assert.equal(field("Purpose 1 name").value, "Their name");
    assert.isTrue(buttonNamed("Save").disabled);
  });

  it("always sends a purpose's three lists of codes, and never the old tagCodes", async () => {
    const {
      conditionCodes,
      collectionMethodCodes,
      internalTagCodes,
      ...withoutLists
    } = draft().purposes[0];
    const routes = routesFor({
      trees: { v2: draft({ purposes: [{ ...withoutLists, tagCodes: [] }] }) },
    });
    routes["PUT /web/consentNoticeVersion/v2"] = (body) => body;
    answer(routes);
    await open();
    await typeInto(field("Purpose 1 name"), "Screening");
    await click(buttonNamed("Add purpose"));
    await click(buttonNamed("Save"));
    const { purposes } = sent().find(({ method }) => method === "PUT").body;
    assert.equal(purposes.length, 2);
    purposes.forEach((saved) => {
      assert.deepEqual(saved.conditionCodes, []);
      assert.deepEqual(saved.collectionMethodCodes, []);
      assert.deepEqual(saved.internalTagCodes, []);
      assert.notProperty(saved, "tagCodes");
    });
  });

  it("shows the server's retired-code warnings as warnings, not errors", async () => {
    answer(
      routesFor({
        trees: {
          v2: draft({
            warnings: [
              {
                elementType: "purpose",
                elementUuid: "p1",
                field: "collectionMethodCodes",
                code: "OLD_METHOD",
                replacedBy: "HOME_VISITS",
                message:
                  'Purpose "Screening and early detection": "Old method" is retired; use "Home visits" instead',
              },
            ],
          }),
        },
      }),
    );
    await open();
    const warning = [
      ...container.querySelectorAll(".MuiAlert-standardWarning"),
    ].find((alert) => alert.textContent.includes('"Old method" is retired'));
    assert.isOk(warning);
    assert.isEmpty([...container.querySelectorAll(".MuiAlert-standardError")]);
  });

  it("asks before leaving with unsaved edits", async () => {
    answer(routesFor());
    await open();
    await typeInto(field("Purpose 1 name"), "Screening");
    window.confirm = jest.fn(() => false);
    await click(buttonNamed("Back to the list"));
    assert.deepEqual(window.confirm.mock.calls, [["Discard unsaved changes?"]]);
    assert.isEmpty(mockNavigate.mock.calls);
    window.confirm = jest.fn(() => true);
    await click(buttonNamed("Back to the list"));
    assert.deepEqual(mockNavigate.mock.calls, [["/appdesigner/consentNotice"]]);
  });
});

describe("ConsentNoticePage: publishing", () => {
  const PUBLISH = "POST /web/consentNoticeVersion/v2/publish";
  const dialogOpen = () =>
    document.body.textContent.includes("Publish this notice?");
  const publishedRoutes = (routes) => {
    routes[PUBLISH] = () => {
      routes[`GET /web/consentNoticeVersion?subjectTypeUuid=${PERSON}`] = [
        summaryOf(live({ uuid: "v2", versionLabel: "2026.1.1", version: 4 })),
        summaryOf(live({ status: "superseded" })),
      ];
      routes["GET /web/consentNoticeVersion/v2"] = live({
        uuid: "v2",
        versionLabel: "2026.1.1",
        version: 4,
      });
      return summaryOf(
        live({ uuid: "v2", versionLabel: "2026.1.1", version: 4 }),
      );
    };
    return routes;
  };

  it("lists what blocks publishing, links to the contact, and opens no dialog", async () => {
    answer(routesFor({ theContact: null }));
    await open();
    await click(buttonNamed("Publish"));
    assert.include(
      text(),
      "The DPDP contact is incomplete. Fill it in on Organisation Details",
    );
    const link = [...container.querySelectorAll("a")].find(
      (a) => a.textContent === "Organisation Details",
    );
    assert.equal(link.getAttribute("href"), "#/admin/organisationDetails");
    assert.isFalse(dialogOpen());
    assert.isEmpty(sent());
  });

  it("opens the dialog with forms no purpose covers shown as warnings", async () => {
    answer(routesFor());
    await open();
    await click(buttonNamed("Publish"));
    assert.isTrue(dialogOpen());
    assert.include(
      document.body.textContent,
      'No purpose covers the form "Screening form"',
    );
  });

  it("publishes only on Confirm, with the label, the choice and the version read", async () => {
    answer(publishedRoutes(routesFor()));
    await open();
    await click(buttonNamed("Publish"));
    assert.isEmpty(sent());
    await click(buttonNamed("Cancel"));
    assert.isEmpty(sent());
    await click(buttonNamed("Publish"));
    await click(buttonNamed("Confirm"));
    assert.deepEqual(sent(), [
      {
        method: "POST",
        url: "/web/consentNoticeVersion/v2/publish",
        body: {
          versionLabel: "2026.1.1",
          reconsentRequired: false,
          version: 3,
        },
      },
    ]);
    assert.isFalse(dialogOpen());
    assert.include(text(), "Version 2026.1.1 is live.");
  });

  it("publishes once on a double click", async () => {
    const reply = deferred();
    const routes = routesFor();
    routes[PUBLISH] = () => reply.promise;
    answer(routes);
    await open();
    await click(buttonNamed("Publish"));
    await click(buttonNamed("Confirm"));
    await click(buttonNamed("Confirm"));
    await act(async () =>
      reply.resolve(
        new HttpError(
          "Version 2026.1.1 is already used for Person. Choose another label",
          400,
        ),
      ),
    );
    assert.equal(sent().length, 1);
  });

  [
    "Enter a version label, such as 2026.1.0",
    "Version label 2026-1 isn't in the form year.major.minor, such as 2026.1.0",
    "Version 2026.0.1 must be later than 2026.1.0, the latest version of Person",
    "Version 2026.1.0 is already used for Person. Choose another label",
    "The notice can't be published yet: Add at least one purpose; The DPDP contact is missing: Website",
  ].forEach((refusal) =>
    it(`shows "${refusal.slice(0, 40)}…" in the dialog and keeps the draft editable`, async () => {
      const routes = routesFor();
      routes[PUBLISH] = new HttpError(refusal, 400, { message: refusal });
      answer(routes);
      await open();
      await click(buttonNamed("Publish"));
      await click(buttonNamed("Confirm"));
      assert.isTrue(dialogOpen());
      assert.include(document.body.textContent, refusal);
      await click(buttonNamed("Cancel"));
      assert.isFalse(field("Purpose 1 name").disabled);
    }),
  );

  it("offers Reload in the dialog when someone else changed the notice", async () => {
    const routes = routesFor();
    routes[PUBLISH] = new HttpError(
      "This notice was changed by someone else since you opened it. Reload it and make your change again",
      400,
    );
    answer(routes);
    await open();
    await click(buttonNamed("Publish"));
    await click(buttonNamed("Confirm"));
    assert.include(
      document.body.textContent,
      "This notice was changed by someone else",
    );
    routes["GET /web/consentNoticeVersion/v2"] = draft({ version: 7 });
    await click(buttonNamed("Reload"));
    assert.isFalse(dialogOpen());
    routes[PUBLISH] = () => new HttpError("stop", 400);
    await click(buttonNamed("Publish"));
    await click(buttonNamed("Confirm"));
    assert.equal(sent().at(-1).body.version, 7);
  });

  it("shows a refusal to read the changes in the dialog", async () => {
    const routes = routesFor();
    routes["GET /web/consentNoticeVersion/v2/changes"] = new HttpError(
      "Notice version v2 not found",
      404,
    );
    answer(routes);
    await open();
    await click(buttonNamed("Publish"));
    assert.include(
      document.body.textContent,
      "Could not read what changed since the live version: Notice version v2 not found",
    );
  });

  it("cannot be cancelled mid-publish, and a failed publish keeps the dialog's contents", async () => {
    const reply = deferred();
    const routes = routesFor();
    routes[PUBLISH] = () => reply.promise;
    answer(routes);
    await open();
    await click(buttonNamed("Publish"));
    await typeInto(field("Version label"), "2026.9.9");
    await click(buttonNamed("Confirm"));
    assert.isTrue(buttonNamed("Cancel").disabled);
    await click(buttonNamed("Cancel"));
    assert.isTrue(dialogOpen());
    await act(async () =>
      reply.resolve(new HttpError("Version 2026.9.9 is already used", 400)),
    );
    assert.isTrue(dialogOpen());
    assert.include(
      document.body.textContent,
      "Nothing has changed since version 2026.1.0",
    );
    assert.include(
      document.body.textContent,
      "Version 2026.9.9 is already used",
    );
    assert.equal(field("Version label").value, "2026.9.9");
  });

  it("keeps Publish disabled until the data items and forms have loaded, and lists no false blockers", async () => {
    const items = deferred();
    const routes = routesFor();
    routes["GET /web/consentPersonalDataItem"] = () => items.promise;
    answer(routes);
    await open();
    assert.isTrue(buttonNamed("Publish").disabled);
    await click(buttonNamed("Publish"));
    assert.notInclude(text(), "can't be published yet");
    assert.isFalse(dialogOpen());
    await act(async () =>
      items.resolve([
        { uuid: "di1", name: "Ration shop visits", voided: false },
      ]),
    );
    assert.isFalse(buttonNamed("Publish").disabled);
    await click(buttonNamed("Publish"));
    assert.notInclude(text(), "can't be published yet");
    assert.isTrue(dialogOpen());
  });

  [
    [
      "data items",
      "GET /web/consentPersonalDataItem",
      "Could not load data items",
    ],
    ["forms", "GET /web/operationalModules/", "Could not load forms"],
  ].forEach(([name, route, failure]) =>
    it(`keeps Publish disabled and shows the error when the ${name} fail to load`, async () => {
      const routes = routesFor();
      routes[route] = new HttpError(failure, 500);
      answer(routes);
      await open();
      assert.isTrue(buttonNamed("Publish").disabled);
      assert.include(text(), failure);
      await click(buttonNamed("Publish"));
      assert.notInclude(text(), "can't be published yet");
      assert.isFalse(dialogOpen());
    }),
  );

  it("without Edit consent notice, Publish is disabled", async () => {
    mockUserInfo = viewer;
    answer(routesFor());
    await open();
    assert.isTrue(buttonNamed("Publish").disabled);
  });
});

describe("ConsentNoticePage: cloning and the contact banner", () => {
  const CLONE = "POST /web/consentNoticeVersion/v1/clone";
  const LIST = `GET /web/consentNoticeVersion?subjectTypeUuid=${PERSON}`;
  const cloned = (routes) => () => {
    routes[LIST] = [summaryOf(draft()), summaryOf(live())];
    return summaryOf(draft());
  };

  it("clones a published version into a new draft and opens it to edit", async () => {
    const routes = routesFor({ versions: [summaryOf(live())] });
    routes[CLONE] = cloned(routes);
    answer(routes);
    await open();
    await click(buttonNamed("Clone"));
    assert.deepEqual(sent(), [
      {
        method: "POST",
        url: "/web/consentNoticeVersion/v1/clone",
        body: undefined,
      },
    ]);
    assert.isOk(buttonNamed("Save"));
    assert.isFalse(field("Purpose 1 name").disabled);
    assert.isUndefined(buttonNamed("Clone"));
  });

  it("clones once on a double click", async () => {
    const reply = deferred();
    const routes = routesFor({ versions: [summaryOf(live())] });
    routes[CLONE] = () => reply.promise;
    answer(routes);
    await open();
    await click(buttonNamed("Clone"));
    await click(buttonNamed("Clone"));
    await act(async () => reply.resolve(new HttpError("stop", 400)));
    assert.equal(sent().length, 1);
  });

  it("opens the draft someone else made, when the server says one already exists", async () => {
    const routes = routesFor({ versions: [summaryOf(live())] });
    routes[CLONE] = () => {
      routes[LIST] = [summaryOf(draft()), summaryOf(live())];
      return new HttpError(
        "A draft already exists for Person (version 2). Open it, or publish it first",
        400,
      );
    };
    answer(routes);
    await open();
    await click(buttonNamed("Clone"));
    assert.include(text(), "A draft already exists for Person (version 2)");
    assert.isOk(buttonNamed("Save"));
  });

  it("shows any other refusal to clone", async () => {
    const routes = routesFor({ versions: [summaryOf(live())] });
    routes[CLONE] = new HttpError("No released consent template set", 404);
    answer(routes);
    await open();
    await click(buttonNamed("Clone"));
    assert.include(text(), "No released consent template set");
  });

  it("says when the contact changed after the live version was published", async () => {
    answer(
      routesFor({
        changes: {
          ...noChanges(),
          changes: [
            {
              kind: "contactChanged",
              elementUuid: null,
              needsFreshConsent: false,
              text: "The data protection contact changed",
            },
          ],
        },
      }),
    );
    await open();
    assert.include(
      text(),
      "The organisation's DPDP contact changed after version 2026.1.0 was published.",
    );
  });

  it("shows no contact banner when the contact is unchanged, or there is no live version", async () => {
    answer(routesFor());
    await open();
    assert.notInclude(text(), "DPDP contact changed");
  });

  it("says when it could not check for a contact change", async () => {
    const routes = routesFor();
    routes["GET /web/consentNoticeVersion/v2/changes"] = new HttpError(
      "Notice version v2 not found",
      404,
    );
    answer(routes);
    await open();
    assert.include(
      text(),
      "Could not check what changed since the live version: Notice version v2 not found",
    );
    assert.isOk(buttonNamed("Save"));
  });

  it("reads no changes for a published version", async () => {
    answer(routesFor({ versions: [summaryOf(live())] }));
    await open();
    const urls = httpClient.fetchJson.mock.calls.map(([url]) => url);
    assert.notInclude(urls.join(" "), "/changes");
  });
});

describe("ConsentNoticePage: what a published notice says", () => {
  const LIVE = `GET /web/publishedConsentNotice/live?subjectTypeUuid=${PERSON}`;
  const boxes = () =>
    [...container.querySelectorAll("[data-notice-says]")].map(
      (box) => box.textContent,
    );
  const publishedRoutes = () => routesFor({ versions: [summaryOf(live())] });

  it("shows the text that was published, though the DPDP contact has changed since", async () => {
    answer(publishedRoutes());
    await open();
    assert.deepEqual(boxes(), [
      "The notice saysWe check you for early signs of: the conditions of that day.",
      "The notice saysWe took photos, in the words of that day.",
      "The notice saysYou can withdraw at any time: tell your ASHA or call us.",
    ]);
  });

  it("shows no sentences, and no error, when the published text does not load", async () => {
    const routes = publishedRoutes();
    routes[LIVE] = new Error("No answer");
    answer(routes);
    await open();
    assert.deepEqual(boxes(), []);
    assert.isEmpty([...container.querySelectorAll(".MuiAlert-standardError")]);
    assert.isOk(field("Purpose 1 name"));
  });

  it("still works the text out for a draft, without reading a published one", async () => {
    answer(routesFor());
    await open();
    assert.lengthOf(boxes(), 3);
    boxes().forEach((box) => assert.include(box, "The notice will say"));
    assert.isEmpty(
      httpClient.fetchJson.mock.calls.filter(([url]) =>
        url.includes("publishedConsentNotice"),
      ),
    );
  });
});
