/** Returns true for environment files that may contain secret values. */
export function isSecretEnvironmentFile(path: string): boolean {
  const basename = path.replace(/\\/g, '/').split('/').pop() || '';
  return /^\.env(?:$|\.(?!example$|sample$|template$)[a-z0-9_-]+$)/i.test(basename);
}
