/** Where to go after confirming. Only our own signed-in pages, so the address cannot send people elsewhere. */
export const safeReturn = (value: string | undefined) =>
  value && /^\/(staff|board|member|account)(\/[a-z-]+)*(\?item=[A-Z0-9-]{1,40})?$/.test(value)
    ? value
    : '/go';
