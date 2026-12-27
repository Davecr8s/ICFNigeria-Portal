/** Shapes of real secrets. Invented ones in tests must not look like these. */
const shapes: [string, RegExp][] = [
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['a payment key', /\b[sr]k_(live|test)_[A-Za-z0-9]{20,}/],
  ['a signing secret', /\bwhsec_[A-Za-z0-9+/=]{24,}/],
  ['a cloud key', /\b(AKIA|ASIA)[0-9A-Z]{16}\b|\bAIza[\w-]{35}\b/],
  ['a repository token', /\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{40,}/],
  [
    'a service token',
    /\bxox[abprs]-[\w-]{20,}|\bSG\.[\w-]{20,}\.[\w-]{20,}|\bre_[A-Za-z0-9]{20,}\b/,
  ],
  ['a signed token', /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{20,}/],
  [
    'a database password',
    /\bpostgres(ql)?:\/\/[^\s:/@]+:(?!change-me|ci-only|pw@|<|\$\{|\.\.\.)[^\s@'"`]{6,}@(?![\w.-]*\.(?:invalid|test)\b)/,
  ],
  [
    'a filled-in setting',
    /^\s*(export\s+)?[A-Z][A-Z_]*(SECRET|KEY|PASSWORD|TOKEN)[A-Z_]*\s*[=:]\s*["']?(?!change-me|ci-only|\$|<)[^\s"'#]{16,}/m,
  ],
];
const settingFile = /(^|\/)(\.env[^/]*|[^/]*\.env\.example|[^/]*\.ya?ml)$/;
/** Reserved names, and the few made-up ones that the tests use to show what is refused. */
const invented =
  /@(?:[\w-]+\.)*(?:test|example|invalid|localhost|local)$|@(?:[\w-]+\.)*example\.(?:com|net|org)$|^(?:noreply|a|user|example)@/i;
/** The one real address that ICF Nigeria publishes itself, in the website header. Exactly this one, not its domain. */
const published = 'info@icfnigeria.org';
const address = /[\w.+-]+@(?:[\w-]+\.)+[a-z]{2,}/gi;

/** Says where and what kind, and never repeats what it found. */
export function secretsIn(file: string, text: string): string[] {
  const found: string[] = [];
  text.split('\n').forEach((line, index) => {
    for (const [name, shape] of shapes) {
      if (name === 'a filled-in setting' && !settingFile.test(file)) continue;
      if (shape.test(line)) found.push(`${file}:${index + 1}: looks like ${name}`);
    }
    for (const one of line.match(address) ?? [])
      if (one !== published && !invented.test(one))
        found.push(`${file}:${index + 1}: an address that may be real`);
  });
  return found;
}
