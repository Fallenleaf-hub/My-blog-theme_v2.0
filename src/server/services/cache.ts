import type { AppBindings } from '../types';

/**
 * Builds a versioned cache Request for Cloudflare Workers Edge Cache API.
 * Incrementing `meta:version` instantly invalidates cached HTML/API responses without needing a Zone API token.
 */
export function buildVersionedCacheKey(requestUrl: string, version: number): Request {
  const url = new URL(requestUrl);
  url.searchParams.set('__cv', String(version));
  return new Request(url.toString(), { method: 'GET' });
}

export async function getEdgeCachedResponse(cacheKey: Request): Promise<Response | undefined> {
  try {
    const cache = (caches as unknown as { default?: Cache }).default;
    if (!cache) return undefined;
    return await cache.match(cacheKey);
  } catch {
    return undefined;
  }
}

export async function putEdgeCachedResponse(cacheKey: Request, response: Response): Promise<void> {
  try {
    const cache = (caches as unknown as { default?: Cache }).default;
    if (!cache) return;
    await cache.put(cacheKey, response.clone());
  } catch {
    // Ignore edge cache errors in local dev
  }
}

export async function purgeCloudflareZoneCache(
  env: AppBindings
): Promise<{ purged: boolean; message: string }> {
  if (!env.CF_ZONE_ID || !env.CF_API_TOKEN) {
    return {
      purged: false,
      message: '已刷新内置边缘缓存版本（未配置 CF_ZONE_ID / CF_API_TOKEN，跳过 Zone Purge）',
    };
  }

  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/zones/${env.CF_ZONE_ID}/purge_cache`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.CF_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ purge_everything: true }),
      }
    );
    const json = (await res.json()) as { success?: boolean; errors?: Array<{ message: string }> };
    if (json.success) {
      return { purged: true, message: '内置缓存版本已刷新，且 Cloudflare 全网 CDN 缓存已清空' };
    }
    return {
      purged: false,
      message: `Zone Purge 失败: ${json.errors?.map((e) => e.message).join(', ') || res.statusText}`,
    };
  } catch (e) {
    return {
      purged: false,
      message: `Zone Purge 异常: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}
