import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Documented medical imaging cases",
  description:
    "Documented imaging cases with public sources: tibial plateau fracture X-ray vs CT, ACL tear MRI, Baker cyst, discoid meniscus, shoulder dislocation and Bankart lesion, hip fracture, knee osteoarthritis, patellar dislocation, elbow fracture, Achilles rupture, rib fracture, ankle fracture and forearm fracture. Not medically reviewed.",
  path: "/cases",
});

export default function CasesLayout({ children }: { children: ReactNode }) {
  return children;
}
