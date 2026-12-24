import { describe, expect, it, vi } from 'vitest';

vi.mock('@/platform/database/client', () => ({ getDatabase: vi.fn() }));
import {
  nigerianStates,
  profileTasks,
  readProfile,
  versionOfProfile,
  type ProfileFields,
} from '@/modules/identity/profile-fields';

const read = (input: object = {}) => {
  const result = readProfile({ ...input });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.fields;
};
const errors = (input: object) => {
  const result = readProfile({ ...input });
  return result.ok ? {} : result.errors;
};

describe('profile fields', () => {
  it('need nothing, and start hidden', () => {
    expect(read()).toEqual({
      biography: '',
      coachingNiche: '',
      linkedinUrl: '',
      phone: '',
      city: '',
      region: '',
      country: '',
      birthday: '',
      showInDirectory: false,
      showEmail: false,
      showPhone: false,
    });
  });

  it('drop everything that is protected or unknown', () => {
    const sent = {
      city: 'Sample City',
      fullName: 'Other',
      chapterId: 'X',
      chapterStatus: 'active',
      tier: 'T',
      credential: 'MCC',
      globalId: 'G1',
      memberId: 'x',
      userId: 'x',
      photoFileId: 'x',
    };
    expect(read(sent)).toEqual(read({ city: 'Sample City' }));
  });

  it('turn a choice on only when its box is ticked', () => {
    expect(read({ showEmail: 'on' }).showEmail).toBe(true);
    for (const value of ['true', '1', true, 'off', ['on']])
      expect(read({ showEmail: value }).showEmail, String(value)).toBe(false);
  });

  it('keep line breaks in a biography, without hidden characters', () => {
    expect(read({ biography: ' One\r\n\r\n\r\n\r\ntwo  \u202e three \n' }).biography).toBe(
      'One\n\ntwo three',
    );
    expect(read({ biography: '<b>x</b>' }).biography).toBe('<b>x</b>');
    expect(errors({ biography: 'x'.repeat(1501) })).toHaveProperty('biography');
  });

  it('check the phone, LinkedIn, country and birthday', () => {
    expect(read({ phone: '0803 000 0000', linkedinUrl: 'linkedin.com/in/Ada-Example/' })).toEqual({
      ...read(),
      phone: '+2348030000000',
      linkedinUrl: 'https://www.linkedin.com/in/ada-example',
    });
    for (const [name, value] of [
      ['phone', '12'],
      ['linkedinUrl', 'javascript:alert(1)'],
      ['linkedinUrl', 'https://linkedin.com.example.test/in/x'],
      ['country', 'Nigeria'],
      ['country', ['NG']],
      ['birthday', '2999-01-01'],
      ['birthday', '1981-02-29'],
    ] as const)
      expect(errors({ [name]: value }), `${name} ${value}`).toHaveProperty(name);
  });

  it('accept only a real state for Nigeria, however it is written', () => {
    expect(new Set(nigerianStates).size).toBe(37);
    for (const [written, stored] of [
      ['Lagos', 'Lagos'],
      [' lagos  STATE ', 'Lagos'],
      ['FCT', 'Federal Capital Territory'],
      ['Abuja', 'Federal Capital Territory'],
    ])
      expect(read({ country: 'NG', region: written }).region).toBe(stored);
    expect(errors({ country: 'NG', region: 'Ashanti' })).toHaveProperty('region');
    expect(read({ country: 'GH', region: 'Ashanti' }).region).toBe('Ashanti');
  });

  it('change the version with every field, whatever the order', () => {
    const base = read({ city: 'A' });
    const reversed = Object.fromEntries(Object.entries(base).reverse()) as ProfileFields;
    expect(versionOfProfile(reversed)).toBe(versionOfProfile(base));
    for (const name of Object.keys(base) as (keyof ProfileFields)[]) {
      const other = { ...base, [name]: typeof base[name] === 'boolean' ? !base[name] : 'other' };
      expect(versionOfProfile(other), name).not.toBe(versionOfProfile(base));
    }
  });
});

describe('profile tasks', () => {
  const full = read({
    biography: 'x',
    coachingNiche: 'x',
    linkedinUrl: 'linkedin.com/in/x',
    phone: '+2348030000000',
    city: 'x',
    region: 'x',
    country: 'GH',
  });
  it('list what is missing and nothing else', () => {
    expect(profileTasks(full, { hasPhoto: true, hasGlobalId: true })).toEqual([]);
    expect(
      profileTasks({ ...full, city: '' }, { hasPhoto: false, hasGlobalId: true }).map(
        (task) => task.field,
      ),
    ).toEqual(['photo', 'city']);
  });
  it('never ask for a birthday, because it is optional and private', () => {
    const all = profileTasks(read(), { hasPhoto: false, hasGlobalId: false });
    expect(all).toHaveLength(9);
    expect(all.map((task) => task.field)).not.toContain('birthday');
  });
});
