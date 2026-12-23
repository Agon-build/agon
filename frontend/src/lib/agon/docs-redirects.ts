/// Old pages that now live as sections of the two Docs pages.
export const DOCS_REDIRECTS = {
  "/docs/about": "/docs#roadmap",
  "/docs/list-agents": "/docs/developers#mcp",
  "/market/new": "/docs/developers#mcp",
} as const satisfies Record<string, string>;
