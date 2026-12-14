// ABDM times are ISO UTC and shown in Indian time. Returns null when the value is not a date, so each caller keeps its
// own fallback text.
export const formatIst = (value, timeStyle) => {
  const d = value ? new Date(value) : null;
  if (!d || isNaN(d.getTime())) return null;
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle,
  });
};
