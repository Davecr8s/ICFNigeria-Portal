const lagos = { timeZone: 'Africa/Lagos' } as const;

export const formatDate = (date: Date) =>
  new Intl.DateTimeFormat('en-GB', { ...lagos, dateStyle: 'medium' }).format(date);

export const formatTime = (date: Date) =>
  new Intl.DateTimeFormat('en-GB', { ...lagos, dateStyle: 'medium', timeStyle: 'short' }).format(
    date,
  );
