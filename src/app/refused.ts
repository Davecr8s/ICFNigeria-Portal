/** The field that a refusal is about, when there is only one. A form without that field shows the words alone. */
const fields: Record<string, string> = {
  invalid_amount: 'amount',
  too_much: 'amount',
  reference_used: 'reference',
  code_used: 'code',
  invalid_day: 'happenedOn',
  wrong_day: 'sendOn',
  invalid_time: 'endsAt',
  invalid_link: 'link',
  too_few_places: 'capacity',
  invalid_email: 'email',
  email_in_use: 'email',
  no_rows: 'headingRow',
  weak: 'new',
};

export const refused = (error: string, code: string) => ({ error, field: fields[code] });
