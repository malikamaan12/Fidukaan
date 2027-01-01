import {staffIdentity} from './studio-password';
import {teamSession} from './studio-team';

const sections = new Set(['orders','customers','enquiries','catalogue','offers','marketing','inventory','partners','activity']);
const adminHost = 'fidukaan.fidukaan.workers.dev';
const mainHost = 'fidukaan.com';

// Keep old staff bookmarks functional without rewriting customer approval URLs.
export function staffRedirect(url:URL) {
  const legacy = /^\/site\/approvals(?:\.html)?\/?$/.test(url.pathname) && url.searchParams.has('admin');
  const dashboard = url.pathname==='/dashboard'||url.pathname.startsWith('/dashboard/')||url.pathname==='/dashboard.html';
  if (!legacy && !dashboard) return null;
  const destination=new URL(url);
  if (url.hostname===adminHost) destination.hostname=mainHost;
  if (legacy) {
    destination.pathname='/dashboard/orders';
    destination.searchParams.delete('admin');
  }
  if (url.pathname==='/dashboard.html') destination.pathname='/dashboard';
  if (destination.pathname.endsWith('/')) destination.pathname=destination.pathname.slice(0,-1);
  if (destination.searchParams.get('lang')!=='ar') destination.searchParams.delete('lang');
  return destination.href===url.href ? null : Response.redirect(destination.href,302);
}

export async function dashboardPage(request:Request,env:Cloudflare.Env){
  if(!['GET','HEAD'].includes(request.method))return null;
  const url=new URL(request.url);
  const redirect=staffRedirect(url);
  if (redirect)return redirect;
  if(env.ASSETS && url.pathname==='/dashboard'){
    const source=await env.ASSETS.fetch(request);
    const headers=new Headers(source.headers);
    headers.set('Cache-Control','private, no-store');
    headers.set('Referrer-Policy','no-referrer');
    headers.set('X-Frame-Options','DENY');
    headers.set('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'");
    return new Response(source.body,{status:source.status,headers});
  }
  if(env.ASSETS && ['/site/approvals','/site/approvals.html'].includes(url.pathname)){
    return env.ASSETS.fetch(request);
  }
  if(!url.pathname.startsWith('/dashboard/'))return null;
  const section=url.pathname.slice('/dashboard/'.length);
  if(!sections.has(section)||!env.ASSETS)return null;
  const identity=await staffIdentity(env.DB,request.headers.get('cookie'));
  const user=await teamSession(env.DB,env.ADMIN_EMAIL,identity);
  const gate=new URL('/dashboard',url);
  if(url.searchParams.get('lang')==='ar')gate.searchParams.set('lang','ar');
  if(!user?.role){
    gate.searchParams.set('next',section);
    if(section==='partners'&&url.searchParams.get('view')==='payouts')gate.searchParams.set('view','payouts');
    for(const name of ['new','enquiry','order','customer','state','payment']){
      const value=url.searchParams.get(name);
      if(value&&/^[a-z0-9-]{1,70}$/i.test(value))gate.searchParams.set(name,value);
    }
    return Response.redirect(gate.href,302);
  }
  const orders=section==='orders'||section==='customers';
  if(user.role!=='owner'&&user.role!=='admin'&&user.role!==(orders?'orders':section))return Response.redirect(gate.href,302);
  const source=await env.ASSETS.fetch(new URL(orders?'/site/approvals':'/site/',url));
  if(!source.ok)return new Response('Dashboard unavailable',{status:503});
  const path=section==='enquiries'?'':'/'+section;
  const html=await source.text();
  const base='<base href="/site/"><link rel="stylesheet" href="/staff-bar.css">'+
    '<script defer data-role="'+user.role+'" src="/staff-bar.js"></script>';
  const content=orders?html.replace('<html lang="en">','<html lang="en">'+base):
    html.replace('<head>','<head>'+base+'<meta name="dukaan-route" content="#/admin'+path+'">');
  const headers=new Headers({'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
    'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex,nofollow','X-Frame-Options':'DENY',
    'Content-Security-Policy':"frame-ancestors 'none'; base-uri 'self'; object-src 'none'"});
  return new Response(request.method==='HEAD'?null:content,{headers});
}
