export interface AppBindings {
  ASSETS: Fetcher;
  LEAFBLOG_KV: KVNamespace;
  ADMIN_PASSWORD?: string;
  AUTH_SECRET?: string;
  GITHUB_TOKEN?: string;
  CF_ZONE_ID?: string;
  CF_API_TOKEN?: string;
}

export type AppContextEnv = {
  Bindings: AppBindings;
  Variables: {
    adminAuthenticated: boolean;
  };
};
