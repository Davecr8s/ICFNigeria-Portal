import { describe, expect, it } from 'vitest';
import { joinLink } from '@/app/join/join-link';
import {
  countries,
  incompleteSteps,
  needsDocument,
  readAnswers,
  readLinkedIn,
  readPhone,
  type AnswerStep,
} from '@/modules/membership/fields';
import { compare, nameKey, type Known } from '@/modules/membership/matches';

const about = {
  fullName: 'Ada Example',
  otherNames: '',
  phone: '08030000000',
  city: 'Lagos',
  country: 'NG',
  birthday: '',
};
const coaching = { niche: '', linkedin: '' };
const global = { credential: 'none', globalMember: 'no', globalId: '' };
const errorsOf = (step: AnswerStep, input: unknown) => {
  const result = readAnswers(step, input);
  return result.ok ? {} : result.errors;
};
const answersOf = (step: AnswerStep, input: unknown) => {
  const result = readAnswers(step, input);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.answers;
};

describe('application answers', () => {
  it('need only the required fields', () => {
    expect(Object.keys(errorsOf('about', {})).sort()).toEqual([
      'city',
      'country',
      'fullName',
      'phone',
    ]);
    expect(Object.keys(errorsOf('global', {})).sort()).toEqual(['credential', 'globalMember']);
    expect(answersOf('about', about)).toEqual({ ...about, phone: '+2348030000000' });
    expect(answersOf('coaching', {})).toEqual(coaching);
    expect(answersOf('global', global)).toEqual(global);
  });

  it.each(['Ọlábísí Adéṣínà', "N'Golo O’Connor-Smith", '李小龍', 'محمد علي', 'Zoë', 'O'])(
    'accept the name %s',
    (fullName) => {
      expect(answersOf('about', { ...about, fullName }).fullName).toBe(fullName.normalize('NFC'));
    },
  );

  it('tidy names without changing them, and drop characters that hide or reverse text', () => {
    const typed = '  Ada\u202e\u0000 \n  Example\u200b ';
    expect(answersOf('about', { ...about, fullName: typed }).fullName).toBe('Ada Example');
    for (const fullName of ['', '   ', '12345', '\u200b', '--'])
      expect(errorsOf('about', { ...about, fullName })).toHaveProperty('fullName');
  });

  it('keep scripts as plain text, and drop fields nobody asked for', () => {
    const fullName = '<script>alert(1)</script>';
    const answers = answersOf('about', {
      ...about,
      fullName,
      status: 'approved',
      role: 'it_admin',
    });
    expect(answers.fullName).toBe(fullName);
    expect(Object.keys(answers)).toEqual(Object.keys(about));
  });

  it('refuse what is too long, of the wrong type or not on the list', () => {
    expect(errorsOf('about', { ...about, fullName: 'a'.repeat(121) })).toHaveProperty('fullName');
    expect(errorsOf('about', { ...about, fullName: ['Ada'] })).toHaveProperty('fullName');
    expect(errorsOf('about', { ...about, country: 'Nigeria' })).toHaveProperty('country');
    expect(errorsOf('global', { ...global, credential: 'constructor' })).toHaveProperty(
      'credential',
    );
    expect(errorsOf('global', { ...global, globalId: '1; drop' })).toHaveProperty('globalId');
    for (const input of [null, 'text', []])
      expect(readAnswers('about', input).ok, String(input)).toBe(false);
  });

  it('leave the birthday optional, but refuse an impossible one', () => {
    expect(answersOf('about', { ...about, birthday: '1980-02-29' }).birthday).toBe('1980-02-29');
    for (const birthday of ['1981-02-29', '1899-12-31', '2999-01-01', '29/02/1980'])
      expect(errorsOf('about', { ...about, birthday }), birthday).toHaveProperty('birthday');
  });

  it.each([
    ['0803 000 0000', '+2348030000000'],
    ['+234 803-000-0000', '+2348030000000'],
    ['+234 0803 000 0000', '+2348030000000'],
    ['00234 803 000 0000', '+2348030000000'],
    ['+44 (20) 7946 0000', '+442079460000'],
    ['+1 202.555.0100', '+12025550100'],
  ])('read the phone number %s', (typed, stored) => expect(readPhone(typed)).toBe(stored));
  it.each(['12345', '8030000000', '+0803000000', '+234 80x', '+1234567890123456', '0123456789'])(
    'refuse the phone number %s',
    (typed) => expect(readPhone(typed)).toBeNull(),
  );

  it('accept LinkedIn profiles only', () => {
    for (const typed of [
      'linkedin.com/in/Ada-Example',
      'https://www.linkedin.com/in/ada-example/',
      'http://ng.linkedin.com/in/ada-example?trk=x#y',
    ])
      expect(readLinkedIn(typed), typed).toBe('https://www.linkedin.com/in/ada-example');
    for (const typed of [
      'javascript:alert(1)//linkedin.com/in/a',
      'https://linkedin.com.evil.example/in/a',
      'https://evil.example/linkedin.com/in/a',
      'https://linkedin.com@evil.example/in/a',
      'https://user@linkedin.com/in/a',
      'https://notlinkedin.com/in/a',
      'https://linkedin.com/company/a',
      'https://linkedin.com/in/',
      'ada',
    ])
      expect(readLinkedIn(typed), typed).toBeNull();
  });

  it('are asked in order, and a step without required answers still has to be seen', () => {
    expect(incompleteSteps({})).toEqual(['about', 'coaching', 'global']);
    expect(incompleteSteps({ ...about, ...global })).toEqual([]);
    expect(incompleteSteps(about)).toEqual(['coaching', 'global']);
    expect(incompleteSteps({ ...about, ...coaching })).toEqual(['global']);
    // Saved before the step was split in two.
    expect(incompleteSteps({ ...about, ...coaching, ...global })).toEqual([]);
  });

  it('ask for a document only when something is claimed', () => {
    expect(needsDocument(global)).toBe(false);
    expect(needsDocument({ ...global, globalMember: 'yes' })).toBe(true);
    expect(needsDocument({ ...global, credential: 'PCC' })).toBe(true);
  });

  it('list every country once, Nigeria first', () => {
    expect(countries[0]).toEqual(['NG', 'Nigeria']);
    expect(new Set(countries.map(([code]) => code)).size).toBe(countries.length);
    for (const [code, name] of countries) expect(name).not.toBe(code);
  });
});

describe('possible duplicates', () => {
  const known: Known = {
    names: ['Ọlábísí Adéṣínà'],
    emails: ['ada@example.test'],
    phone: '+2348030000000',
    linkedin: 'https://www.linkedin.com/in/ada',
    globalIds: ['ABC-1'],
  };
  const nobody: Known = { names: [], emails: [], phone: '', linkedin: null, globalIds: ['', null] };

  it('are found across spelling, order and format', () => {
    expect(compare(known, { ...nobody, names: ['ADESINA, Olabisi'] })).toEqual(['name']);
    expect(compare(known, { ...nobody, phone: '0803 000 0000' })).toEqual(['phone']);
    expect(compare(known, { ...nobody, emails: ['Ada@Example.test'] })).toEqual(['email']);
    expect(compare(known, { ...nobody, linkedin: 'linkedin.com/in/ADA/' })).toEqual(['linkedin']);
    expect(compare(known, { ...nobody, globalIds: ['abc-1'] })).toEqual(['global_id']);
    expect(compare(known, known)).toHaveLength(5);
  });

  it('are not made of empty or unreadable values', () => {
    expect(compare(nobody, nobody)).toEqual([]);
    expect(
      compare(
        { ...nobody, phone: 'none', linkedin: '-' },
        { ...nobody, phone: 'none', linkedin: '-' },
      ),
    ).toEqual([]);
    expect(nameKey('李小龍')).toBe('李小龍');
  });
});

it('Join leads somewhere only once there is somewhere to go', () => {
  const JOIN_URL = 'https://www.example.test/join';
  expect(joinLink({ JOIN_URL: undefined, APPLICATIONS_MODE: 'closed' })).toBeUndefined();
  expect(joinLink({ JOIN_URL: undefined, APPLICATIONS_MODE: 'open' })).toBe('/join');
  expect(joinLink({ JOIN_URL, APPLICATIONS_MODE: 'closed' })).toBe(JOIN_URL);
});
