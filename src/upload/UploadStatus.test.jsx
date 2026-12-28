import { act } from "react";
import { createRoot } from "react-dom/client";
import UploadStatus from "./UploadStatus";

const mockState = {
  bulkUpload: {
    page: 0,
    statuses: {
      totalElements: 1,
      content: [
        {
          uuid: "job-uuid",
          fileName: "subjects & visits.csv",
          s3Key: "bulkuploads/input/example/job-uuid-subjects_&_visits.csv",
          type: "Subject---Person",
          status: "COMPLETED",
          skipped: 0,
        },
      ],
    },
  },
};
jest.mock("react-redux", () => ({
  useDispatch: () => jest.fn(),
  useSelector: (selector) => selector(mockState),
}));
jest.mock("./reducers", () => ({ getStatuses: jest.fn() }));
jest.mock("common/utils/httpClient", () => ({ httpClient: {} }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

it("downloads the uploaded file by the job's uuid", async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(<UploadStatus />));

  const links = [...container.querySelectorAll("a")].map((link) =>
    link.getAttribute("href"),
  );
  expect(links).toEqual(["/import/inputFile?jobUuid=job-uuid"]);

  act(() => root.unmount());
  container.remove();
});
