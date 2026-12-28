import { all, call, put, takeLatest, take } from "redux-saga/effects";
import { forkRestartingOnNetworkError } from "../rootApp/restartOnNetworkError";
import { setOperationalModules, setUploadStatus, types } from "./reducers";
import api from "./api";
import { mapOperationalModules } from "../common/adapters";

export function* onLoadWatcher() {
  yield takeLatest(types.GET_OPERATIONAL_MODULES, onLoadWorker);
}

export function* onLoadWorker() {
  const operationalModules = yield call(api.fetchOperationalModules);
  yield put(setOperationalModules(yield call(mapOperationalModules, operationalModules)));
}

export function* getExportJobStatusesWatcher() {
  while (true) {
    const action = yield take(types.GET_UPLOAD_JOB_STATUSES);
    yield call(getExportJobStatusesWorker, action);
  }
}

export function* getExportJobStatusesWorker({ page }) {
  try {
    const jobStatus = yield call(api.fetchUploadJobStatuses, { page });
    yield put(setUploadStatus(jobStatus));
  } finally {
    yield put({ type: types.FINISH_UPLOAD_JOB_STATUSES });
  }
}

export default function* onLoadSaga() {
  yield all([onLoadWatcher, getExportJobStatusesWatcher].map(forkRestartingOnNetworkError));
}
