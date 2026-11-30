import { useFindingDetailDesign } from "./app-context";
import { canonicalFindingUrl, rawFindingUrl } from "./canonical-findings";
import { isCanonicalFindingId } from "./published-finding";

const findingDetail = (id: string) => `/findings/${encodeURIComponent(id)}`;
const originalDetail = (id: string) => `/findings/raw/${encodeURIComponent(id)}`;

function designFindingUrl(id: string) {
  return isCanonicalFindingId(id) ? findingDetail(id) : originalDetail(id);
}

export function useFindingDetailUrls() {
  const design = useFindingDetailDesign();
  return {
    findingUrl: design ? designFindingUrl : findingDetail,
    canonicalFindingUrl: design ? findingDetail : canonicalFindingUrl,
    rawFindingUrl: design ? originalDetail : rawFindingUrl,
  };
}
