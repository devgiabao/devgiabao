import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const outDir = path.join(__dirname, 'data');
const outPath = path.join(outDir, 'github.json');

const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';

const QUERY = `
query ProfileStats($login: String!, $cursor: String) {
  user(login: $login) {
    login
    followers {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      totalRepositoryContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
    repositories(
      first: 100
      after: $cursor
      ownerAffiliations: OWNER
      isFork: false
      orderBy: { field: STARGAZERS, direction: DESC }
    ) {
      totalCount
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

async function fetchGraphQL(token, login, cursor = null) {
  const res = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${login}-profile-cards`,
    },
    body: JSON.stringify({
      query: QUERY,
      variables: { login, cursor },
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${text}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data.user;
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('No GITHUB_TOKEN found; skipping GitHub API fetch (render will use sample data if no cached data exists).');
    process.exit(0);
  }

  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  const username = config.username;
  if (!username) {
    throw new Error('Missing "username" in profile/config.json');
  }

  let firstUser = await fetchGraphQL(token, username, null);
  if (!firstUser) {
    throw new Error(`GitHub user "${username}" not found.`);
  }

  const allRepos = [...(firstUser.repositories.nodes || [])];
  let pageInfo = firstUser.repositories.pageInfo;
  while (pageInfo?.hasNextPage) {
    const nextUser = await fetchGraphQL(token, username, pageInfo.endCursor);
    allRepos.push(...(nextUser.repositories.nodes || []));
    pageInfo = nextUser.repositories.pageInfo;
  }

  let totalStars = 0;
  const langTotals = new Map();

  for (const repo of allRepos) {
    totalStars += repo.stargazerCount || 0;
    for (const edge of repo.languages?.edges || []) {
      const name = edge.node?.name;
      if (!name) continue;
      const prev = langTotals.get(name) || { name, size: 0, color: edge.node.color || '#888888' };
      prev.size += edge.size || 0;
      langTotals.set(name, prev);
    }
  }

  const totalLangBytes = Array.from(langTotals.values()).reduce((sum, l) => sum + l.size, 0);
  const languages = Array.from(langTotals.values())
    .sort((a, b) => b.size - a.size)
    .map((l) => ({
      name: l.name,
      size: l.size,
      color: l.color,
      percentage: totalLangBytes > 0 ? (l.size / totalLangBytes) * 100 : 0,
    }));

  const contrib = firstUser.contributionsCollection;
  const calendar = contrib.contributionCalendar;

  const data = {
    isSample: false,
    fetchedAt: new Date().toISOString(),
    username: firstUser.login,
    followers: firstUser.followers.totalCount,
    repos: firstUser.repositories.totalCount,
    stars: totalStars,
    commits: contrib.totalCommitContributions + (contrib.restrictedContributionsCount || 0),
    prs: contrib.totalPullRequestContributions,
    issues: contrib.totalIssueContributions,
    totalContributions: calendar.totalContributions,
    weeks: calendar.weeks.map((w) =>
      w.contributionDays.map((d) => ({
        date: d.date,
        count: d.contributionCount,
        level: d.contributionLevel,
      }))
    ),
    languages,
  };

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub data for ${username} to ${path.relative(rootDir, outPath)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
