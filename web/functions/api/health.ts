export const onRequestGet: PagesFunction = async () => {
  return Response.json(
    {
      ok: true,
      service: "paypilot-agent",
      chainId: 44005,
      network: "QDay Aevum Testnet",
      token: "tUSD8",
      note: "This agent stages payment intents. It cannot transfer tUSD8.",
    },
    { headers: { "cache-control": "no-store" } },
  );
};
