export type PublishedMembership = {
  canonicalId: string;
  membershipId: string;
};

export const isCanonicalFindingId = (id: string) => /^acf_[0-9a-f]{32}$/.test(id);
export const isFindingMembershipId = (id: string) => /^afm_[0-9a-f]{64}$/.test(id);

export function publishedFindingPath({ canonicalId, membershipId }: PublishedMembership) {
  return `/findings/${encodeURIComponent(canonicalId)}?${new URLSearchParams({ membership_id: membershipId })}`;
}

export function fixDetailUrl(id: string) {
  return `/fixes/${encodeURIComponent(id)}`;
}
