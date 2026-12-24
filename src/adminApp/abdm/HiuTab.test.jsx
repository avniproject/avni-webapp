// The HIU screens against NHA's M3 cases (HIU_FLOW_102, 104, 202, 301), from the 26 Oct 2026 compliance run.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { HiuTab, RecordsTab, isAbhaAddress } from "./Abdm";
import * as api from "./api";

jest.mock("./api", () => ({
  errorMessage: (e) => String(e),
  getConsentRequests: jest.fn(() => Promise.resolve([])),
  createConsentRequest: jest.fn(() =>
    Promise.resolve({ uuid: "u-1", status: "REQUESTED" }),
  ),
  getConsentRecords: jest.fn(() => Promise.resolve([])),
}));
jest.mock("../../common/utils/httpClient", () => ({
  __esModule: true,
  httpClient: {},
  default: {},
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;
beforeEach(() => {
  jest.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const render = (element) => act(async () => root.render(element));
const field = (name) => container.querySelector(`[name="${name}"]`);
const setValue = async (el, value) => {
  const proto =
    el.tagName === "SELECT"
      ? window.HTMLSelectElement.prototype
      : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
  await act(async () =>
    el.dispatchEvent(
      new window.Event(el.tagName === "SELECT" ? "change" : "input", {
        bubbles: true,
      }),
    ),
  );
};
const click = (el) => act(async () => el.click());
const button = (text) =>
  [...container.querySelectorAll("button")].find((b) =>
    b.textContent.includes(text),
  );

describe("HIU · Request records", () => {
  it("sends the requester, the purpose, the record types and the expiry chosen", async () => {
    await render(<HiuTab onViewRecords={() => {}} />);

    await setValue(field("abhaAddress"), "shyam@abdm");
    await setValue(field("requesterName"), "Dr. Asha Rao");
    await setValue(field("requesterRegistrationNumber"), "REG-1234");
    await setValue(field("purposeCode"), "PUBHLTH");
    await click(
      container.querySelector('input[name="hiType"][value="OPConsultation"]'),
    );
    await click(
      container.querySelector('input[name="hiType"][value="Prescription"]'),
    );
    await setValue(field("expiry"), "2026-12-31");
    await click(button("Request consent"));

    expect(api.createConsentRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        abhaAddress: "shyam@abdm",
        requesterName: "Dr. Asha Rao",
        requesterRegistrationNumber: "REG-1234",
        purposeCode: "PUBHLTH",
        hiTypes: ["OPConsultation", "Prescription"],
        expiry: "2026-12-31",
      }),
    );
  });

  it("starts with no requester and no record type chosen, and both requester fields required", async () => {
    await render(<HiuTab onViewRecords={() => {}} />);

    expect(field("requesterName").value).toBe("");
    expect(field("requesterRegistrationNumber").value).toBe("");
    expect(field("requesterName").required).toBe(true);
    expect(field("requesterRegistrationNumber").required).toBe(true);
    expect(
      container.querySelectorAll('input[name="hiType"]:checked').length,
    ).toBe(0);
  });

  it("will not send until both the requester's name and registration number are filled", async () => {
    await render(<HiuTab onViewRecords={() => {}} />);
    await setValue(field("abhaAddress"), "shyam@abdm");
    await click(
      container.querySelector('input[name="hiType"][value="Prescription"]'),
    );
    expect(button("Request consent").disabled).toBe(true);

    await setValue(field("requesterName"), "Dr. Asha Rao");
    expect(button("Request consent").disabled).toBe(true);

    await setValue(field("requesterRegistrationNumber"), "  ");
    expect(button("Request consent").disabled).toBe(true);

    await setValue(field("requesterRegistrationNumber"), "REG-1234");
    expect(button("Request consent").disabled).toBe(false);
  });

  it("sends one request when the button is clicked twice, and can send again once it is answered", async () => {
    let answer;
    api.createConsentRequest.mockImplementation(
      () => new Promise((resolve, reject) => (answer = { resolve, reject })),
    );
    await render(<HiuTab onViewRecords={() => {}} />);
    await setValue(field("abhaAddress"), "shyam@abdm");
    await setValue(field("requesterName"), "Dr. Asha Rao");
    await setValue(field("requesterRegistrationNumber"), "REG-1234");
    await click(
      container.querySelector('input[name="hiType"][value="Prescription"]'),
    );

    // Both clicks in one go, before the button can grey out.
    await act(async () => {
      button("Request consent").click();
      button("Request consent").click();
    });
    expect(api.createConsentRequest).toHaveBeenCalledTimes(1);
    expect(button("Request consent").disabled).toBe(true);

    await act(async () => answer.reject("Eka did not take the request"));
    expect(container.textContent).toContain("Eka did not take the request");
    expect(button("Request consent").disabled).toBe(false);

    await click(button("Request consent"));
    expect(api.createConsentRequest).toHaveBeenCalledTimes(2);
    await act(async () => answer.resolve({ uuid: "u-1", status: "REQUESTED" }));
    expect(button("Request consent").disabled).toBe(false);
  });

  it("will not send something that is not an ABHA address", async () => {
    await render(<HiuTab onViewRecords={() => {}} />);

    await setValue(field("abhaAddress"), "rm -rf /");

    expect(button("Request consent").disabled).toBe(true);
    expect(container.textContent).toContain("Not an ABHA address");
    expect(isAbhaAddress("Shyam Kumar")).toBe(false);
    expect(isAbhaAddress("shyam")).toBe(true);
    expect(isAbhaAddress("shyam.k@abdm")).toBe(true);
    expect(isAbhaAddress("shyam@gmail.com")).toBe(false);
  });

  it("lists the patient, what was granted, and when each status came", async () => {
    api.getConsentRequests.mockResolvedValue([
      {
        uuid: "u-1",
        abhaAddress: "ramesh.gond@abdm",
        patientName: "Ramesh Gond",
        abhaNumber: "xx-xxxx-xxxx-9012",
        consentRequestId: "cr-1",
        purposeCode: "CAREMGT",
        hiTypes: ["OPConsultation", "Prescription"],
        from: "2026-01-01T00:00:00.000Z",
        to: "2026-10-25T23:59:59.000Z",
        expiry: "2026-11-25T00:00:00.000Z",
        status: "GRANTED",
        statusHistory: [
          { status: "REQUESTED", at: "2026-10-25T10:00:00.000Z" },
          { status: "GRANTED", at: "2026-10-25T10:05:00.000Z" },
        ],
        createdAt: "2026-10-25T10:00:00.000Z",
        artefacts: [],
      },
    ]);

    await render(<HiuTab onViewRecords={() => {}} />);

    const text = container.textContent;
    expect(text).toContain("Ramesh Gond");
    expect(text).toContain("xx-xxxx-xxxx-9012");
    expect(text).toContain("Care management");
    expect(text).toContain("OPConsultation, Prescription");
    expect(text).toContain("1 Jan 2026");
    expect(text).toContain("25 Nov 2026");
    expect(text).toContain("REQUESTED 25 Oct 2026");
    expect(text).toContain("GRANTED 25 Oct 2026");
  });
});

describe("HIU · a patient the user may not view", () => {
  const request = (uuid, more) => ({
    uuid,
    abhaAddress: `${uuid}@abdm`,
    purposeCode: "CAREMGT",
    hiTypes: [],
    status: "GRANTED",
    statusHistory: [],
    artefacts: [],
    ...more,
  });
  const rows = () => [...container.querySelectorAll("tbody tr")];

  it("is not called unregistered, and their records cannot be opened", async () => {
    api.getConsentRequests.mockResolvedValue([
      request("hidden", { patientHidden: true, abhaAddress: null }),
      request("elsewhere", { patientHidden: false }),
    ]);

    await render(<HiuTab onViewRecords={() => {}} />);

    const [hidden, elsewhere] = rows();
    expect(hidden.textContent).toContain(
      "You do not have access to this patient",
    );
    expect(hidden.textContent).not.toContain("Not registered here");
    expect(hidden.querySelector("button").disabled).toBe(true);
    expect(elsewhere.textContent).toContain("Not registered here");
    expect(elsewhere.textContent).toContain("elsewhere@abdm");
    expect(elsewhere.querySelector("button").disabled).toBe(false);
  });
});

describe("HIU · a request Eka gave no clear answer to", () => {
  it("shows the request as UNKNOWN with the reason", async () => {
    api.getConsentRequests.mockResolvedValue([
      {
        uuid: "u-2",
        abhaAddress: "ramesh.gond@abdm",
        patientName: "Ramesh Gond",
        purposeCode: "CAREMGT",
        hiTypes: ["OPConsultation"],
        status: "UNKNOWN",
        error:
          "Eka gave no clear answer; the request may have reached the patient",
        statusHistory: [],
        createdAt: "2026-10-25T10:00:00.000Z",
        artefacts: [],
      },
    ]);

    await render(<HiuTab onViewRecords={() => {}} />);

    expect(container.textContent).toContain("UNKNOWN");
    expect(container.textContent).toContain(
      "Eka gave no clear answer; the request may have reached the patient",
    );
  });
});

describe("Refreshing by itself", () => {
  const later = (ms) =>
    act(async () => {
      jest.advanceTimersByTime(ms);
    });

  it("shows a withdrawal that comes after the grant, with no click", async () => {
    jest.useFakeTimers();
    try {
      let status = "GRANTED";
      api.getConsentRequests.mockImplementation(() =>
        Promise.resolve([
          {
            uuid: "u-1",
            abhaAddress: "ramesh.gond@abdm",
            status,
            statusHistory: [],
            artefacts: [],
          },
        ]),
      );
      await render(<HiuTab onViewRecords={() => {}} />);
      expect(container.textContent).toContain("GRANTED");

      status = "REVOKED";
      await later(10000);

      expect(container.textContent).toContain("REVOKED");
    } finally {
      jest.useRealTimers();
    }
  });

  it("fetches records once, and again only when asked", async () => {
    jest.useFakeTimers();
    try {
      let records = [];
      api.getConsentRecords.mockImplementation(() => Promise.resolve(records));
      api.getConsentRequests.mockImplementation(() => Promise.resolve([]));
      await render(
        <RecordsTab
          request={{
            uuid: "u-1",
            abhaAddress: "ramesh.gond@abdm",
            status: "GRANTED",
          }}
        />,
      );
      expect(container.textContent).toContain("No records received yet.");
      expect(api.getConsentRecords).toHaveBeenCalledTimes(1);

      records = [
        {
          careContextReference: "visit-1",
          hipId: "hip-1",
          receivedAt: "2026-10-26T11:00:00.000Z",
          checksumMatched: true,
          bundle: { resourceType: "Bundle", entry: [] },
        },
      ];
      await later(60000);
      expect(api.getConsentRecords).toHaveBeenCalledTimes(1);
      expect(container.textContent).not.toContain("visit-1");

      const refresh = [...container.querySelectorAll("button")].find((b) =>
        b.textContent.includes("Refresh"),
      );
      await act(async () => refresh.click());

      expect(api.getConsentRecords).toHaveBeenCalledTimes(2);
      expect(container.textContent).toContain("visit-1");
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("Records", () => {
  it("shows no records for a consent the patient withdrew, and does not ask for them", async () => {
    await render(
      <RecordsTab
        request={{
          uuid: "u-1",
          abhaAddress: "ramesh.gond@abdm",
          status: "REVOKED",
        }}
      />,
    );

    expect(container.textContent).toContain(
      "the patient withdrew this consent",
    );
    expect(api.getConsentRecords).not.toHaveBeenCalled();
  });

  it("shows no records for a consent that has expired", async () => {
    await render(
      <RecordsTab
        request={{
          uuid: "u-1",
          abhaAddress: "ramesh.gond@abdm",
          status: "EXPIRED",
        }}
      />,
    );

    expect(container.textContent).toContain("expired");
    expect(api.getConsentRecords).not.toHaveBeenCalled();
  });
});

describe("Consent request polling", () => {
  const later = (ms) =>
    act(async () => {
      jest.advanceTimersByTime(ms);
    });
  it("stops the quick poll after its time limit", async () => {
    jest.useFakeTimers();
    try {
      api.getConsentRequests.mockImplementation(() =>
        Promise.resolve([
          {
            uuid: "u-1",
            abhaAddress: "a.b@abdm",
            status: "REQUESTED",
            statusHistory: [],
            artefacts: [],
          },
        ]),
      );
      await render(<HiuTab onViewRecords={() => {}} />);
      const steps = async (n) => {
        for (let i = 0; i < n; i++) await later(1000);
      };
      await steps(5 * 60);
      api.getConsentRequests.mockClear();

      // the quick poll (every 3 seconds) is over: nothing is asked in the 9 seconds before the 10-second refresh
      await steps(9);
      expect(api.getConsentRequests).not.toHaveBeenCalled();

      await steps(1);
      expect(api.getConsentRequests).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("Records of a consent that ends while open", () => {
  const later = (ms) =>
    act(async () => {
      jest.advanceTimersByTime(ms);
    });
  const granted = {
    uuid: "u-1",
    abhaAddress: "ramesh.gond@abdm",
    status: "GRANTED",
  };
  const records = [
    {
      careContextReference: "visit-1",
      hipId: "hip-1",
      receivedAt: "2026-10-26T11:00:00.000Z",
      checksumMatched: true,
      bundle: { resourceType: "Bundle", entry: [] },
    },
  ];
  const open = async (listStatus) => {
    api.getConsentRecords.mockImplementation(() => Promise.resolve(records));
    api.getConsentRequests.mockImplementation(() =>
      Promise.resolve([{ ...granted, status: listStatus() }]),
    );
    await render(<RecordsTab request={granted} />);
  };

  it("clears the records and shows the ended text when the request is revoked", async () => {
    jest.useFakeTimers();
    try {
      let status = "GRANTED";
      await open(() => status);
      expect(container.textContent).toContain("visit-1");

      status = "REVOKED";
      await later(10000);

      expect(container.textContent).not.toContain("visit-1");
      expect(container.textContent).toContain(
        "the patient withdrew this consent",
      );
      expect(api.getConsentRecords).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  // The records are dropped when the consent ends, not just hidden: opened again as granted, they do not come back
  // before a new fetch answers.
  it("drops the records when the request is revoked, so they do not come back when it is opened again as granted", async () => {
    jest.useFakeTimers();
    try {
      let status = "GRANTED";
      await open(() => status);
      expect(container.textContent).toContain("visit-1");
      status = "REVOKED";
      await later(10000);

      api.getConsentRecords.mockImplementation(() => new Promise(() => {}));
      const shown = [];
      const observer = new MutationObserver((changes) =>
        changes.forEach((c) =>
          c.addedNodes.forEach((n) => shown.push(n.textContent)),
        ),
      );
      observer.observe(container, { childList: true, subtree: true });
      await render(<RecordsTab request={{ ...granted }} />);
      observer
        .takeRecords()
        .forEach((c) => c.addedNodes.forEach((n) => shown.push(n.textContent)));
      observer.disconnect();

      expect(api.getConsentRecords).toHaveBeenCalledTimes(2);
      expect(shown.filter((t) => t.includes("visit-1"))).toEqual([]);
      expect(container.textContent).not.toContain("visit-1");
    } finally {
      jest.useRealTimers();
    }
  });

  it("keeps the records of a request that is still granted, with no re-fetch", async () => {
    jest.useFakeTimers();
    try {
      await open(() => "GRANTED");
      await later(10000);

      expect(container.textContent).toContain("visit-1");
      expect(api.getConsentRecords).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("Records tab refresh and polling", () => {
  const later = (ms) =>
    act(async () => {
      jest.advanceTimersByTime(ms);
    });
  const granted = {
    uuid: "u-1",
    abhaAddress: "ramesh.gond@abdm",
    status: "GRANTED",
  };
  const rec = (ref) => ({
    careContextReference: ref,
    hipId: "hip-1",
    receivedAt: "2026-10-26T11:00:00.000Z",
    checksumMatched: true,
    bundle: { resourceType: "Bundle", entry: [] },
  });

  it("stops asking for the request's status once the consent has ended", async () => {
    jest.useFakeTimers();
    try {
      let status = "GRANTED";
      api.getConsentRecords.mockImplementation(() => Promise.resolve([]));
      api.getConsentRequests.mockImplementation(() =>
        Promise.resolve([{ ...granted, status }]),
      );
      await render(<RecordsTab request={granted} />);
      status = "REVOKED";
      await later(10000);
      expect(api.getConsentRequests).toHaveBeenCalledTimes(1);

      await later(60000);
      expect(api.getConsentRequests).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("does not poll at all for a consent that was already ended when opened", async () => {
    jest.useFakeTimers();
    try {
      api.getConsentRequests.mockImplementation(() => Promise.resolve([]));
      await render(<RecordsTab request={{ ...granted, status: "REVOKED" }} />);
      await later(60000);
      expect(api.getConsentRequests).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("drops the answer of an earlier fetch when Refresh starts a newer one", async () => {
    jest.useFakeTimers();
    try {
      let first;
      api.getConsentRequests.mockImplementation(() => Promise.resolve([]));
      api.getConsentRecords
        .mockImplementationOnce(() => new Promise((r) => (first = r)))
        .mockImplementationOnce(() => Promise.resolve([rec("newer")]));
      await render(<RecordsTab request={granted} />);

      const refresh = [...container.querySelectorAll("button")].find((b) =>
        b.textContent.includes("Refresh"),
      );
      await act(async () => refresh.click());
      expect(container.textContent).toContain("newer");

      await act(async () => first([rec("older")]));
      expect(container.textContent).toContain("newer");
      expect(container.textContent).not.toContain("older");
    } finally {
      jest.useRealTimers();
    }
  });
});
