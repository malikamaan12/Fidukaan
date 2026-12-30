const roles = ['admin', 'orders', 'inventory'] as const;
type Role = typeof roles[number] | 'owner';
type Identity = {email:string, userId:string,username?:string} | null;
type Member = {name:string, role:typeof roles[number]};
type Session = {email:string, role:Role|null, name:string};
type Store = D1Database | undefined;

function emailOf(value:unknown) {
  if (typeof value !== 'string') return '';
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[a-z0-9_+.'%-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) &&
    !email.includes('..') ? email : '';
}

// Only a verified staff session is used. Re-read access on each request
// so changing or disabling an account takes effect during an active session.
export async function teamSession(db:Store, owner:string|undefined, identity:Identity):Promise<Session|null> {
  const email = emailOf(identity?.email);
  if (!identity?.userId || !email) return null;
  const root = emailOf(owner);
  if (root && root === email) return {email, role:'owner', name:''};
  const row = root && db ? await db.prepare(
    'SELECT name, role FROM studio_team WHERE email=? AND enabled=1'
  ).bind(email).first<Member>() : null;
  return row && roles.includes(row.role) ? {email, name:row.name, role:row.role} : {email, role:null, name:''};
}

export function permitted(session:Session|null, area:'admin'|'orders'|'inventory') {
  return session?.role === 'owner' || session?.role === 'admin' || session?.role === area;
}

function json(data:unknown, status = 200) {
  return Response.json(data, {status, headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}

export async function teamRequest(request:Request, db:Store, owner:string|undefined, identity:Identity) {
  const url = new URL(request.url);
  const denied = async () => {
    // Discard rejected writes without parsing or keeping their contents.
    // Leaving an unread request body can disrupt the next keep-alive request.
    try { await request.body?.pipeTo(new WritableStream<Uint8Array>()); } catch {}
    return json({error:'denied'},403);
  };
  const invalid = () => json({error:'invalid'},400);
  const unavailable = () => json({error:'unavailable'},503);
  try {
    const user = await teamSession(db, owner, identity);
    if (request.method === 'GET' && !url.searchParams.has('members')) return json({user:user?.role?{...user,username:identity?.username}:null});
    if (user?.role !== 'owner') return denied();
    if (!db) return unavailable();
    if (request.method === 'GET') {
      const {results} = await db.prepare(
        'SELECT t.email,t.name,t.role,t.enabled,t.revision,t.changed_at,l.username FROM studio_team t LEFT JOIN studio_logins l ON l.email=t.email WHERE t.email<>? ORDER BY t.enabled DESC, t.name COLLATE NOCASE, t.email'
      ).bind(user.email).all();
      return json({members:results});
    }
    if (request.method !== 'POST' || request.headers.get('origin') !== url.origin ||
        request.headers.get('X-Dukaan') !== 'team' || request.headers.get('content-type')?.split(';')[0] !== 'application/json')
      return denied();
    if (Number(request.headers.get('Content-Length')) > 4096) return invalid();
    const text = await request.text();
    if (text.length > 4096) return invalid();
    let input;
    try { input = JSON.parse(text); } catch { return invalid(); }
    const email = emailOf(input?.email);
    if (!email || email === user.email) return invalid();
    const {action, revision, role, enabled} = input;
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name || name.length > 80 || /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(name) || !roles.includes(role)) return invalid();
    if (action === 'add') {
      const result = await db.prepare(
        'INSERT INTO studio_team(email,name,role,changed_at,changed_by) VALUES (?,?,?,?,?) ON CONFLICT(email) DO NOTHING'
      ).bind(email,name,role,Date.now(),user.email).run();
      return result.meta.changes ? json({ok:true},201) : json({error:'duplicate'},409);
    }
    if (action !== 'update' || !Number.isSafeInteger(revision) || revision < 1 || typeof enabled !== 'boolean') return invalid();
    const result = await db.prepare(
      'UPDATE studio_team SET name=?,role=?,enabled=?,revision=revision+1,changed_at=?,changed_by=? WHERE email=? AND revision=?'
    ).bind(name,role,Number(enabled),Date.now(),user.email,email,revision).run();
    return result.meta.changes ? json({ok:true}) : json({error:'stale'},409);
  } catch { return unavailable(); }
}
