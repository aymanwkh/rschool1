import { db } from '~/db.server';

export async function getCurrentStudyYear(now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const activeYear = await db
    .selectFrom('study_years')
    .select(['id', 'year_no', 'name'])
    .where('first_semester_date', '<=', today)
    .orderBy('first_semester_date', 'desc')
    .orderBy('year_no', 'desc')
    .executeTakeFirst();

  if (activeYear) {
    return activeYear;
  }

  return db
    .selectFrom('study_years')
    .select(['id', 'year_no', 'name'])
    .where('first_semester_date', '>', today)
    .orderBy('first_semester_date', 'asc')
    .orderBy('year_no', 'asc')
    .executeTakeFirst();
}
