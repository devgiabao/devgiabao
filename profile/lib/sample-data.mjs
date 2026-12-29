/**
 * Deterministic sample GitHub dataset used ONLY when profile/data/github.json
 * does not exist (e.g. no GITHUB_TOKEN). Cards using this display "Sample data".
 */
export function buildSampleData(username) {
  const endDate = new Date('2026-12-29T00:00:00Z');
  const totalDays = 53 * 7;
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - (totalDays - 1));

  // Align startDate to Sunday
  const dayOfWeek = startDate.getUTCDay();
  startDate.setUTCDate(startDate.getUTCDate() - dayOfWeek);

  const weeks = [];
  let totalContributions = 0;

  // Deterministic pseudo-random helper
  let seed = 42197;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(startDate);
      dt.setUTCDate(startDate.getUTCDate() + w * 7 + d);
      const iso = dt.toISOString().slice(0, 10);

      // Carve a realistic 21-day longest streak in weeks 29..31 and a 5-day current streak at the end
      let count = 0;
      if (w >= 29 && w <= 31) {
        count = 2 + Math.floor(nextRand() * 7);
      } else if (w === 52 && d >= 2) {
        count = 1 + Math.floor(nextRand() * 5);
      } else {
        const r = nextRand();
        if (r > 0.35) {
          count = Math.floor(Math.pow(nextRand(), 1.6) * 10) + 1;
        }
      }

      totalContributions += count;
      let level = 'NONE';
      if (count >= 8) level = 'FOURTH_QUARTILE';
      else if (count >= 5) level = 'THIRD_QUARTILE';
      else if (count >= 3) level = 'SECOND_QUARTILE';
      else if (count >= 1) level = 'FIRST_QUARTILE';

      days.push({ date: iso, count, level });
    }
    weeks.push(days);
  }

  return {
    isSample: true,
    username,
    followers: 48,
    repos: 24,
    stars: 67,
    commits: 412,
    prs: 36,
    issues: 19,
    totalContributions,
    weeks,
    languages: [
      { name: 'Python', size: 42000, color: '#3572A5', percentage: 42.0 },
      { name: 'JavaScript', size: 24000, color: '#EAB308', percentage: 24.0 },
      { name: 'C++', size: 15000, color: '#F34B7D', percentage: 15.0 },
      { name: 'TypeScript', size: 9000, color: '#3178C6', percentage: 9.0 },
      { name: 'PHP', size: 6000, color: '#777BB4', percentage: 6.0 },
      { name: 'HTML', size: 4000, color: '#E34C26', percentage: 4.0 },
    ],
  };
}
