/** "2027-03-02" as "02/03/27", the warehouse date style. */
export function shortDay(day: string) {
  const [year, month, date] = day.split("-");
  return `${date}/${month}/${year.slice(2)}`;
}
