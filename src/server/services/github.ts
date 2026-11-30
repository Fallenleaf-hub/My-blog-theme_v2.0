import type { GitHubSyncCache, HomeLayoutConfig } from '../../shared/types';
import { getGitHubCache, saveGitHubCache } from './kv';

const SYNC_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export function isGitHubCacheStale(cache: GitHubSyncCache | null): boolean {
  if (!cache?.fetchedAt) return true;
  const age = Date.now() - new Date(cache.fetchedAt).getTime();
  return Number.isNaN(age) || age > SYNC_TTL_MS;
}

export async function syncGitHubMetrics(
  kv: KVNamespace,
  homeConfig: HomeLayoutConfig,
  githubToken?: string
): Promise<GitHubSyncCache> {
  const existing = await getGitHubCache(kv);
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'LeafBlog-v2-Worker',
  };
  if (githubToken) {
    headers.Authorization = `Bearer ${githubToken}`;
  }

  let stars = existing?.stars;
  let commits = existing?.commits;
  let activeRepos = existing?.activeRepos;
  let heatmap = existing?.heatmap;
  const errors: string[] = [];

  // 1. Star count for Star Project
  if (homeConfig.starProject.syncGithubStars && homeConfig.starProject.githubRepo.includes('/')) {
    try {
      const repo = homeConfig.starProject.githubRepo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, '');
      const res = await fetch(`https://api.github.com/repos/${repo}`, { headers });
      if (res.ok) {
        const json = (await res.json()) as { stargazers_count?: number };
        if (typeof json.stargazers_count === 'number') {
          stars = json.stargazers_count;
        }
      } else {
        errors.push(`Repo API ${res.status}`);
      }
    } catch (e) {
      errors.push(`Repo fetch failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // 2. Pulse activity & heatmap
  if (homeConfig.pulse.syncGithub && homeConfig.pulse.githubUsername.trim()) {
    const username = homeConfig.pulse.githubUsername.trim();

    if (githubToken) {
      // GraphQL API for exact contribution calendar (last 24 weeks = 168 days)
      try {
        const query = `
          query($login: String!) {
            user(login: $login) {
              repositories(ownerAffiliations: OWNER, isFork: false) { totalCount }
              contributionsCollection {
                contributionCalendar {
                  totalContributions
                  weeks {
                    contributionDays {
                      contributionCount
                    }
                  }
                }
              }
            }
          }
        `;
        const res = await fetch('https://api.github.com/graphql', {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, variables: { login: username } }),
        });
        if (res.ok) {
          const payload = (await res.json()) as {
            data?: {
              user?: {
                repositories?: { totalCount?: number };
                contributionsCollection?: {
                  contributionCalendar?: {
                    totalContributions?: number;
                    weeks?: Array<{ contributionDays: Array<{ contributionCount: number }> }>;
                  };
                };
              };
            };
          };
          const user = payload.data?.user;
          const cal = user?.contributionsCollection?.contributionCalendar;
          if (cal) {
            commits = cal.totalContributions ?? commits;
            activeRepos = user?.repositories?.totalCount ?? activeRepos;
            const allDays = (cal.weeks || []).flatMap((w) => w.contributionDays);
            const recent168 = allDays.slice(-168);
            heatmap = recent168.map((d) => {
              if (d.contributionCount <= 0) return 0;
              if (d.contributionCount <= 2) return 1;
              if (d.contributionCount <= 5) return 2;
              if (d.contributionCount <= 10) return 3;
              return 4;
            });
          }
        } else {
          errors.push(`GraphQL API ${res.status}`);
        }
      } catch (e) {
        errors.push(`GraphQL failed: ${e instanceof Error ? e.message : String(e)}`);
      }
    } else {
      // Public REST fallback (no token needed)
      try {
        const [userRes, eventsRes] = await Promise.all([
          fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers }),
          fetch(`https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=100`, { headers }),
        ]);
        if (userRes.ok) {
          const u = (await userRes.json()) as { public_repos?: number };
          if (typeof u.public_repos === 'number') activeRepos = u.public_repos;
        }
        if (eventsRes.ok) {
          const events = (await eventsRes.json()) as Array<{ created_at?: string; type?: string }>;
          const dayCounts = new Map<string, number>();
          for (const ev of events) {
            if (!ev.created_at) continue;
            const day = ev.created_at.slice(0, 10);
            dayCounts.set(day, (dayCounts.get(day) || 0) + 1);
          }
          const cells: number[] = [];
          const now = Date.now();
          for (let i = 167; i >= 0; i--) {
            const d = new Date(now - i * 86400000).toISOString().slice(0, 10);
            const cnt = dayCounts.get(d) || 0;
            cells.push(cnt === 0 ? 0 : cnt === 1 ? 1 : cnt <= 3 ? 2 : cnt <= 6 ? 3 : 4);
          }
          if (cells.some((c) => c > 0)) {
            heatmap = cells;
          }
        }
      } catch (e) {
        errors.push(`Public REST failed: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  const nextCache: GitHubSyncCache = {
    stars,
    commits,
    activeRepos,
    heatmap,
    fetchedAt: new Date().toISOString(),
    source: errors.length === 0 ? 'github' : existing?.source || 'manual',
    error: errors.length > 0 ? errors.join('; ') : undefined,
  };

  await saveGitHubCache(kv, nextCache);
  return nextCache;
}
