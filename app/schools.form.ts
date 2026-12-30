import { isValidDate } from './study-years.form';

export type YesNo = 'yes' | 'no';

export interface SchoolValues {
  name: string;
  expire_date: string | null;
  multi_branch: YesNo;
  multi_program: YesNo;
  address: string | null;
  logo: string | null;
}

export function isYesNo(value: string): value is YesNo {
  return value === 'yes' || value === 'no';
}

export function readSchoolValues(formData: FormData) {
  const name = String(formData.get('name') || '').trim();
  if (!name) {
    return { error: 'schools.errors.required' } as const;
  }

  const expireDate = String(formData.get('expire_date') || '').trim();
  if (expireDate && !isValidDate(expireDate)) {
    return { error: 'schools.errors.invalidDate' } as const;
  }

  const multiBranch = String(formData.get('multi_branch') || 'no').trim() || 'no';
  if (!isYesNo(multiBranch)) {
    return { error: 'schools.errors.invalidFlag' } as const;
  }

  const multiProgram = String(formData.get('multi_program') || 'no').trim() || 'no';
  if (!isYesNo(multiProgram)) {
    return { error: 'schools.errors.invalidFlag' } as const;
  }

  const address = String(formData.get('address') || '').trim();
  const logo = String(formData.get('logo') || '').trim();

  return {
    values: {
      name,
      expire_date: expireDate || null,
      multi_branch: multiBranch,
      multi_program: multiProgram,
      address: address || null,
      logo: logo || null,
    } satisfies SchoolValues,
  };
}
