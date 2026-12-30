import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../app/chatgpt-auth';
import { permitted, teamSession } from './studio-team';

export const ownerEmail = () => (env as unknown as {ADMIN_EMAIL?:string}).ADMIN_EMAIL;
async function canAccess(area:'admin'|'orders'|'inventory') {
  try {
    return permitted(await teamSession(env.DB, ownerEmail(), await getChatGPTUser()), area);
  } catch {
    return false;
  }
}

export const isStudioAdmin = () => canAccess('admin');
export const canManageApprovals = () => canAccess('orders');
export const canManageInventory = () => canAccess('inventory');
