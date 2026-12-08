declare module 'passport-gitlab2' {
  // Minimal typing: the package ships none and only `Strategy` is used.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export const Strategy: new (
    options: Record<string, unknown>,
    verify: any,
  ) => any;
}
