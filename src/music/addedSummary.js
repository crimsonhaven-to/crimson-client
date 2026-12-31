export function addedSummary(addedCount, totalCount) {
  const already = Math.max(0, (totalCount ?? addedCount) - addedCount);
  const noun = addedCount === 1 ? 'song' : 'songs';
  return already > 0
    ? `Added ${addedCount} ${noun} (${already} already here).`
    : `Added ${addedCount} ${noun}.`;
}
