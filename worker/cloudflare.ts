import worker from "./index";
import { cloudflareRequest } from "../lib/cloudflare-auth.mjs";
import { notifyStudio } from "../lib/enquiry-mail";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

export default {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    const authenticated = await cloudflareRequest(request, env);
    if (authenticated instanceof Response) return authenticated;
    const response = await worker.fetch(authenticated, env, ctx);
    notifyStudio(authenticated, response, env, ctx);
    return response;
  },
};
