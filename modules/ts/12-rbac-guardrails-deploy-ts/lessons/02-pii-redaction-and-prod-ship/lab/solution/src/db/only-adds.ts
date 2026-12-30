/** What the old copy doesn't notice. A column is only safe if it may be empty or has a default, because the old copy doesn't fill it. */
const SAFE = [
  /^CREATE (TABLE|INDEX|EXTENSION)\b/i,
  /^ALTER TABLE \S+ ADD COLUMN (?![^,]*\bNOT NULL\b)[^,]*$/i,
  /^ALTER TABLE \S+ ADD COLUMN (?=[^,]*\bDEFAULT\b)[^,]*$/i,
];
/** We have looked at these ourselves. This one fills a column that is new in the same file. */
const LOOKED_AT = [`UPDATE "reports" SET "status" = 'finished' WHERE "result" IS NOT NULL`];

/**
 * During a release, the old and the new copies of Atlas use the same database. So a migration may add something, but the old code must still work.
 * Returns every statement that isn't on our short list. Remove an old column in a later release, when no copy uses it any more.
 */
export function onlyAdds(migration: string): string[] {
  const statements = migration.replace(/--.*$/gm, "").split(";").map((one) => one.trim().replace(/\s+/g, " ")).filter(Boolean);
  return statements.filter((one) => !SAFE.some((safe) => safe.test(one)) && !LOOKED_AT.includes(one));
}
