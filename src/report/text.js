export function renderTextReport(results) {
  const lines = [];
  for (const result of results) {
    lines.push(`${result.status.toUpperCase()} ${result.id} ${result.message}`);
    if (result.details) {
      lines.push(`  ${JSON.stringify(result.details)}`);
    }
  }

  const counts = countStatuses(results);
  lines.push("");
  lines.push(`Summary: ${counts.pass} passed, ${counts.fail} failed, ${counts.warn} warnings, ${counts.skip} skipped`);
  return lines.join("\n");
}

export function countStatuses(results) {
  return results.reduce(
    (counts, result) => {
      counts[result.status] = (counts[result.status] ?? 0) + 1;
      return counts;
    },
    { pass: 0, fail: 0, warn: 0, skip: 0 },
  );
}
