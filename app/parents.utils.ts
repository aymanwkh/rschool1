export function getParentBirthDateLimits(now = new Date()) {
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const latest = new Date(today);
  latest.setUTCFullYear(latest.getUTCFullYear() - 20);
  const earliest = new Date(today);
  earliest.setUTCFullYear(earliest.getUTCFullYear() - 100);

  return {
    minDate: earliest.toISOString().slice(0, 10),
    maxDate: latest.toISOString().slice(0, 10),
  };
}

export function isParentBirthDateInAgeRange(birthDate: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    return false;
  }

  const parsedDate = new Date(`${birthDate}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== birthDate) {
    return false;
  }

  const { minDate, maxDate } = getParentBirthDateLimits(now);
  return birthDate >= minDate && birthDate <= maxDate;
}
