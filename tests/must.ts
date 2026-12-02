export const must = <T>(value: T | undefined | null): T => {
  if (value === undefined || value === null) throw new Error('expected a value')
  return value
}
