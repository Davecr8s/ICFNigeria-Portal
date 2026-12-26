import { mostShown } from '@/platform/limits';

/** Under a list of waiting work that has reached its limit. */
export const MoreWaiting = ({ shown }: { shown: number }) =>
  shown >= mostShown && <p>The first {mostShown} are shown. Others follow as these are decided.</p>;
