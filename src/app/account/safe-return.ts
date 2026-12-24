/** Where to go after confirming. Only our own signed-in pages, so the address cannot send people elsewhere. */
export const safeReturn = (value: string | undefined) =>
  value && /^\/(staff|board|member|account)(\/[a-z-]+)*$/.test(value) ? value : '/go';
