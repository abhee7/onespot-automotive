import { permanentRedirect } from "next/navigation";
import { POWERTRONIC } from "@/lib/powertronic/constants";

// The motorcycle list moved to the PowerTRONIC collection (/brands/race-dynamics/powertronic).
// 308 permanent redirect; every query parameter is carried over (browsers keep any #fragment themselves).

export const dynamic = "force-dynamic";

export default async function LegacyPowertronicListPage({ searchParams }: PageProps<"/powertronic/motorcycles">) {
  const sp = await searchParams;
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (Array.isArray(v)) for (const x of v) p.append(k, x);
    else if (v !== undefined) p.append(k, v);
  }
  const qs = p.toString();
  permanentRedirect(qs ? `${POWERTRONIC.listPath}?${qs}` : POWERTRONIC.listPath);
}
