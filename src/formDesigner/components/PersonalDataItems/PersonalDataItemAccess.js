import { Privilege } from "openchs-models";
import UserInfo from "../../../common/model/UserInfo";

// The list, create, edit and show pages each check this themselves, so an address typed in directly is read-only too.
export const canEditPersonalDataItems = (userInfo) =>
  !!userInfo && UserInfo.hasPrivilege(userInfo, Privilege.PrivilegeType.EditConsentNotice);

export const LIST_PATH = "/appdesigner/personalDataItem";
export const createPath = () => `${LIST_PATH}/create`;
export const editPath = (uuid) => `${LIST_PATH}/${uuid}`;
export const showPath = (uuid) => `${LIST_PATH}/${uuid}/show`;
