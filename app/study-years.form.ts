export interface StudyYearValues {
  year_no: number;
  name: string;
  first_semester_date: string;
  second_semester_date: string;
  setting_id: number;
}

export function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
