import worker from "./index";
import { cloudflareRequest } from "../lib/cloudflare-auth.mjs";
import { notifyStudio } from "../lib/enquiry-mail";
import {dispatchMail} from "../lib/marketing";
import { isStudioFilm, serveStudioFilm } from "../lib/launch-video.mjs";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

export default {
  async scheduled(event:ScheduledController,env:Cloudflare.Env) {
    if(!env.DB)return;
    if(new Date(event.scheduledTime).getUTCMinutes()===0){
      await env.DB.batch([
        env.DB.prepare("DELETE FROM visit_events WHERE id IN (SELECT id FROM visit_events WHERE at<? LIMIT 10000)").bind(Date.now()-90*86400000),
        env.DB.prepare("DELETE FROM shop_signins WHERE expires_at<=?").bind(Date.now())
      ]);
    }
    await dispatchMail(env.DB,env);
  },
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    const url = new URL(request.url);
    if ((request.method === 'GET' || request.method === 'HEAD') &&
        (url.hostname === 'www.fidukaan.com' || (url.hostname === 'fidukaan.com' && url.protocol === 'http:'))) {
      url.protocol = 'https:';
      url.host = 'fidukaan.com';
      return Response.redirect(url.href, 301);
    }
    if (env.ASSETS && isStudioFilm(new URL(request.url).pathname) &&
        (request.method === "GET" || request.method === "HEAD")) {
      return serveStudioFilm(request, env.ASSETS);
    }
    const authenticated = await cloudflareRequest(request, env);
    if (authenticated instanceof Response) return authenticated;
    const response = await worker.fetch(authenticated, env, ctx);
    notifyStudio(authenticated, response, env, ctx);
    return response;
  },
};
