export const steps = [
  ['Apply', 'Send your details and supporting documents.'],
  ['Review', 'The Membership team checks your application and may ask for more.'],
  ['Pay', 'If you are approved, you receive an invoice. Membership follows confirmed payment.'],
] as const;

export function JoiningSteps() {
  return (
    <ol className="mt-8 grid gap-8 md:grid-cols-3">
      {steps.map(([title, text], index) => (
        <li key={title} className="border-indigo border-t-4 pt-4">
          <h3 className="text-heading">
            {index + 1}. {title}
          </h3>
          <p className="mt-2 max-w-prose">{text}</p>
        </li>
      ))}
    </ol>
  );
}
