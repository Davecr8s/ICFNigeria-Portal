import { Icon } from './icons';

/** Where a person is in a form with several steps. The sentence says it all; the bar only shows it. */
export function StepProgress({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <div className="grid gap-3">
      <p className="text-muted font-semibold">
        Step {current} of {steps.length}
      </p>
      <ol aria-label="Steps" className="flex gap-2">
        {steps.map((name, index) => {
          const number = index + 1;
          const done = number < current;
          const here = number === current;
          return (
            <li
              key={name}
              aria-current={here ? 'step' : undefined}
              className={`min-w-0 flex-1 border-t-8 pt-2 ${done || here ? 'border-indigo' : 'border-line'}`}
            >
              <span
                className={`flex items-start gap-1 text-sm max-md:sr-only ${here ? 'text-ink font-bold' : 'text-muted'}`}
              >
                {done && <Icon name="check" className="mt-0.5 size-4" />}
                <span>
                  {name}
                  {done && <span className="sr-only"> (done)</span>}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
