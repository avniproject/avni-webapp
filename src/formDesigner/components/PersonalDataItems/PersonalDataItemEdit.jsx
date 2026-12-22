import { useParams } from "react-router-dom";
import PersonalDataItemForm from "./PersonalDataItemForm";

const PersonalDataItemEdit = () => {
  const { id } = useParams();
  return <PersonalDataItemForm uuid={id} />;
};

export default PersonalDataItemEdit;
