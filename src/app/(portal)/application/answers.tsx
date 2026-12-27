import { formatDate } from '@/app/format';
import { countryName, credentials, type AnswerStep } from '@/modules/membership';

type Answers = Record<string, string>;
const empty = 'Not given';

const about = (answers: Answers) => [
  ['Full name', answers.fullName],
  ['Other names', answers.otherNames],
  ['Phone', answers.phone],
  ['City or town', answers.city],
  ['Country', answers.country && countryName(answers.country)],
  ['Birthday', answers.birthday && formatDate(new Date(`${answers.birthday}T12:00:00Z`))],
];
const coaching = (answers: Answers) => [
  ['Coaching niche', answers.niche],
  ['LinkedIn', answers.linkedin],
];
const global = (answers: Answers) => [
  ['ICF credential (your claim)', credentials[answers.credential as keyof typeof credentials]],
  [
    'ICF Global member (your claim)',
    answers.globalMember && (answers.globalMember === 'yes' ? 'Yes' : 'No'),
  ],
  ['ICF Global ID (your claim)', answers.globalId],
];

const parts = { about, coaching, global };

/** Shows a person their own answers. Text only: nothing they typed becomes a link. */
export function AnswerList({ part, answers }: { part: AnswerStep; answers: Answers }) {
  return (
    <dl className="divide-line divide-y">
      {parts[part](answers).map(([label, value]) => (
        <div key={label} className="grid gap-x-4 py-2 sm:grid-cols-[14rem_1fr]">
          <dt className="text-muted font-semibold">{label}</dt>
          <dd className="text-ink wrap-anywhere">{value || empty}</dd>
        </div>
      ))}
    </dl>
  );
}
