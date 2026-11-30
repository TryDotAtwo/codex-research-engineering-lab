import { z } from "zod";

const repositoryName = /^[a-z0-9-]+\/[a-z0-9_.-]+$/i;

function githubRepository(name: string) {
  if (!repositoryName.test(name) || /^\.{1,2}$/.test(name.split("/")[1]!))
    return undefined;
  return `https://github.com/${name.toLowerCase()}`;
}

function repositoryFromLocation(value: string, kind: "blob" | "tree") {
  // Match only a scanner's GitHub location. Advisory and portal links are unrelated.
  const match =
    /^https:\/\/github\.com\/([^/]+\/[^/]+)\/(blob|tree)\/([^?#\\\s]+)$/i.exec(
      value,
    );
  if (!match || match[2] !== kind || /(?:^|\/)\.{1,2}(?:\/|$)/.test(match[3]!))
    return undefined;
  return githubRepository(match[1]!);
}

const wiz = z.object({
  vulnerableAsset: z.object({
    nativeType: z.literal("github#repositoryBranch").nullish(),
    type: z.literal("REPOSITORY_BRANCH").nullish(),
    name: z.string().nullish(),
    cloudProviderURL: z.string(),
  }),
});
const endor = z.object({
  spec: z.object({ location_urls: z.record(z.string(), z.string()) }),
});
const snyk = z.object({
  PROJECT_ORIGIN: z.literal("github"),
  PROJECT_TARGET: z.string(),
});

/** Read only the scanner's repository identity for the displayed observation. */
export function importedRepositoryUrl(provider: string, source: unknown) {
  if (provider === "wiz") {
    const asset = wiz.safeParse(source).data?.vulnerableAsset;
    if (!asset || (!asset.type && !asset.nativeType)) return undefined;
    const url = repositoryFromLocation(asset.cloudProviderURL, "tree");
    const [owner, repo] = asset.name?.split("/") ?? [];
    if (owner && repo && githubRepository(`${owner}/${repo}`) !== url)
      return undefined;
    return url;
  }
  if (provider === "snyk") {
    const row = snyk.safeParse(source).data;
    return row && githubRepository(row.PROJECT_TARGET);
  }
  if (provider === "endor") {
    const locations = endor.safeParse(source).data?.spec.location_urls;
    if (!locations) return undefined;
    const urls = new Set(
      Object.values(locations).map((url) =>
        repositoryFromLocation(url, "blob"),
      ),
    );
    if (urls.size === 1) return urls.values().next().value;
  }
  return undefined;
}
