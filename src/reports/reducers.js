import _ from "lodash";

const prefix = "app/reports/reducer/metadata/";

export const types = {
  FINISH_UPLOAD_JOB_STATUSES: `${prefix}FINISH_UPLOAD_JOB_STATUSES`,
  SET_UPLOAD_JOB_STATUSES: `${prefix}SET_UPLOAD_JOB_STATUSES`,
  GET_UPLOAD_JOB_STATUSES: `${prefix}GET_UPLOAD_JOB_STATUSES`,
  SET_OPERATIONAL_MODULES: `${prefix}SET_OPERATIONAL_MODULES`,
  GET_OPERATIONAL_MODULES: `${prefix}GET_OPERATIONAL_MODULES`,
  GET_ACTIVITY_REPORT: `${prefix}GET_ACTIVITY_REPORT`,
  SET_ACTIVITY_REPORT: `${prefix}SET_ACTIVITY_REPORT`,
};

export const setUploadStatus = (exportJobStatuses) => ({
  type: types.SET_UPLOAD_JOB_STATUSES,
  exportJobStatuses,
});

export const getUploadStatuses = (page) => ({
  type: types.GET_UPLOAD_JOB_STATUSES,
  page,
});

export const setOperationalModules = (operationalModules) => ({
  type: types.SET_OPERATIONAL_MODULES,
  operationalModules,
});

export const getOperationalModules = () => ({
  type: types.GET_OPERATIONAL_MODULES,
});

const initialState = { operationalModules: {}, exportJobsLoading: false };

// reducer
export default function (state = initialState, action) {
  switch (action.type) {
    case types.GET_UPLOAD_JOB_STATUSES:
      return { ...state, exportJobsLoading: true };
    case types.FINISH_UPLOAD_JOB_STATUSES:
      return { ...state, exportJobsLoading: false };
    case types.SET_UPLOAD_JOB_STATUSES: {
      return {
        ...state,
        exportJobStatuses: action.exportJobStatuses,
      };
    }
    case types.SET_OPERATIONAL_MODULES: {
      return {
        ...state,
        operationalModules: action.operationalModules,
      };
    }
    case types.SET_ACTIVITY_REPORT: {
      return {
        ...state,
        activityReport: action.activityReport,
      };
    }
    default:
      if (_.get(action, "payload.error")) {
        console.log(action.payload.error);
      }
      return state;
  }
}

export const selectOperationalModules = (state) => state.reports.operationalModules;
