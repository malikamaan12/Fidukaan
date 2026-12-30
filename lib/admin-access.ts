import { env } from 'cloudflare:workers';
import {headers} from 'next/headers';
import {staffIdentity} from './studio-password';

export async function getStaffIdentity() {
  const h=await headers();
  const origin=h.get('origin');
  if (origin && (origin==='null'||new URL(origin).host!==h.get('host')))return null;
  return staffIdentity(env.DB,h.get('cookie'));
}
import { permitted, teamSession } from './studio-team';

export const ownerEmail = () => (env as unknown as {ADMIN_EMAIL?:string}).ADMIN_EMAIL;
async function canAccess(area:'admin'|'orders'|'inventory') {
  try {
    return permitted(await teamSession(env.DB, ownerEmail(), await getStaffIdentity()), area);
  } catch {
    return false;
  }
}

export const isStudioAdmin = () => canAccess('admin');
export const canManageApprovals = () => canAccess('orders');
export const canManageInventory = () => canAccess('inventory');
