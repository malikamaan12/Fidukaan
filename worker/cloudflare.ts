import worker from "./index";
import {dashboardPage} from "../lib/dashboard-page";
import {partnerPasswordRequest} from "../lib/partner-password";
import {passwordRequest} from "../lib/studio-password";
import { cloudflareRequest } from "../lib/cloudflare-auth.mjs";
import { storeRedirect } from "../lib/public-origin.mjs";
import { indexNowProof } from "../lib/indexnow.mjs";
import { notifyStudio } from "../lib/enquiry-mail";
import {dispatchMail} from "../lib/marketing";
import {publishScheduledGuide} from "../lib/guide-publisher";
import { isStudioFilm, serveStudioFilm } from "../lib/launch-video.mjs";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

export default {
  async scheduled(event:ScheduledController,env:Cloudflare.Env,ctx:ExecutionContext) {
    if(!env.DB)return;
    ctx.waitUntil(publishScheduledGuide(env,event.scheduledTime));
    if(new Date(event.scheduledTime).getUTCMinutes()===0){
      await env.DB.batch([
        env.DB.prepare("DELETE FROM visit_events WHERE id IN (SELECT id FROM visit_events WHERE at<? LIMIT 10000)").bind(Date.now()-90*86400000),
        env.DB.prepare("DELETE FROM partner_sessions WHERE expires<=?").bind(Date.now()),
        env.DB.prepare("DELETE FROM studio_sessions WHERE expires<=?").bind(Date.now()),
        env.DB.prepare("DELETE FROM studio_password_links WHERE expires<=?").bind(Date.now()),
        env.DB.prepare("DELETE FROM studio_login_limits WHERE expires<=?").bind(Date.now()),
        env.DB.prepare("DELETE FROM shop_signins WHERE expires_at<=?").bind(Date.now())
      ]);
    }
    await dispatchMail(env.DB,env);
  },
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    const redirect = storeRedirect(request);
    if (redirect) return redirect;
    const { pathname } = new URL(request.url);
    if((pathname==='/partners'||pathname==='/partners/') && env.ASSETS && ['GET','HEAD'].includes(request.method)){
      const source=await env.ASSETS.fetch(new URL('/site/',request.url));
      if(!source.ok)return new Response('Portal unavailable',{status:503});
      const html=(await source.text()).replace('<head>','<head><base href="/site/"><meta name="dukaan-route" content="#/partners">');
      return new Response(request.method==='HEAD'?null:html,{headers:{
        'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
        'X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"frame-ancestors 'none'; base-uri 'self'; object-src 'none'"
      }});
    }
    if(pathname==='/api/partners/auth')return partnerPasswordRequest(request,env.DB);
    if(pathname==='/api/team/auth'){
      return passwordRequest(request,env,job=>ctx.waitUntil(job));
    }
    if(pathname.startsWith('/dashboard')||pathname.startsWith('/site/approvals')){
      const page=await dashboardPage(request,env);
      if(page)return page;
    }
    if (pathname.endsWith(".txt")) {
      const proof = await indexNowProof(request);
      if (proof) return proof;
    }
    if (env.ASSETS && isStudioFilm(pathname) &&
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
