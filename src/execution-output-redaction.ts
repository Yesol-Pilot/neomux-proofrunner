export function redactExecutionOutput(
  output: string,
  privatePaths: (string | undefined)[]
): string {
  let redacted = output
  const paths = privatePaths
    .filter((value): value is string => Boolean(value))
    .sort((left, right) => right.length - left.length)
  for (const privatePath of paths) {
    const pathVariants = new Set([
      privatePath,
      privatePath.replaceAll('\\', '/'),
      privatePath.replaceAll('/', '\\')
    ])
    for (const pathVariant of pathVariants) {
      const escaped = pathVariant.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
      redacted = redacted.replace(new RegExp(escaped, 'giu'), '[local-path]')
    }
  }
  return redacted.replace(/(Bearer\s+)[^\s]+/giu, '$1[redacted]')
}
