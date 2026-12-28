const now = new Date();

export const today = toISODate(now);
export const oneYearFromToday = toISODate(
  new Date(now.getFullYear() + 1, now.getMonth(), now.getDate()),
);

function toISODate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
