import type { DirectoryEntry } from '@/modules/identity';
import { countryName, credentials } from '@/modules/membership';
import { Fact } from '../../staff/membership/members/request-card';
import { Portrait } from './portrait';

export const placeOf = ({
  city,
  region,
  country,
}: Pick<DirectoryEntry, 'city' | 'region' | 'country'>) =>
  [city, region, country && countryName(country)]
    .filter((part, index, all) => part && all.indexOf(part) === index)
    .join(', ');
export const credentialName = (code: string) =>
  credentials[code as keyof typeof credentials] ?? code;

const link = 'text-indigo inline-block py-1 font-semibold underline wrap-anywhere';

/** One person, with only what they chose to show. */
export function EntryDetails({ entry, own = false }: { entry: DirectoryEntry; own?: boolean }) {
  const place = placeOf(entry);
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-5">
        <Portrait id={entry.id} name={entry.name} has={entry.hasPhoto} size="large" />
        <div className="grid min-w-0 gap-1">
          {own && <p className="text-heading text-ink wrap-anywhere">{entry.name}</p>}
          {entry.niche && <p className="text-ink wrap-anywhere">{entry.niche}</p>}
          {place && <p className="wrap-anywhere">{place}</p>}
        </div>
      </div>
      {entry.biography && (
        <p className="max-w-prose wrap-anywhere whitespace-pre-line">{entry.biography}</p>
      )}
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {entry.credentials.length > 0 && (
          <Fact label="Verified credential">
            {entry.credentials.map(credentialName).join('; ')}
          </Fact>
        )}
        {entry.linkedin && (
          <Fact label="LinkedIn">
            <a href={entry.linkedin} target="_blank" rel="noreferrer" className={link}>
              {entry.linkedin.replace('https://www.', '')}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </Fact>
        )}
        {entry.email && (
          <Fact label="Email">
            <a href={`mailto:${entry.email}`} className={link}>
              {entry.email}
            </a>
          </Fact>
        )}
        {entry.phone && (
          <Fact label="Phone">
            <a href={`tel:${entry.phone}`} className={link}>
              {entry.phone}
            </a>
          </Fact>
        )}
      </dl>
    </div>
  );
}
