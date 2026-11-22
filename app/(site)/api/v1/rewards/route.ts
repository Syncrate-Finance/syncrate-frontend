import { getAddress } from "viem";
import { getCampaign } from "@/server/campaign/service";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams,
    keys = [...query.keys()];
  if (keys.some((k) => k !== "address") || keys.length !== new Set(keys).size)
    return Response.json(
      { error: "Invalid rewards request." },
      { status: 400 },
    );
  let address: string | null = null;
  if (query.has("address")) {
    try {
      address = getAddress(query.get("address")!).toLowerCase();
    } catch {
      return Response.json(
        { error: "Invalid wallet address." },
        { status: 400 },
      );
    }
  }
  return Response.json(await getCampaign(address), {
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
