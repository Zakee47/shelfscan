import { bays, type Job } from './model';

export type Session = {
  send(job: Job): Promise<Job>;
  captures(): Promise<Map<string, string>>;
};
const key = 'shelfscan:market07:job';

function valid(value: unknown): value is Job {
  if (!value || typeof value !== 'object') return false;
  const job = value as Partial<Job>;
  return typeof job.id === 'string' && typeof job.started === 'number' && Number.isFinite(job.started)
    && (job.night === 'previous' || job.night === 'current')
    && (job.kind === 'scan' || (job.kind === 'robot'
      && (job.robot === 'humanoid' || job.robot === 'cart') && bays.some(bay => bay.id === job.bay)));
}

function deliver(value: unknown, onJob: (job: Job) => void) {
  if (valid(value)) onJob(value);
}

export async function connectSession(onJob: (job: Job) => void, setState: (state: string) => void): Promise<Session> {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const publicKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !publicKey) {
    setState('Local demo');
    const channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(key);
    if (channel) channel.onmessage = event => deliver(event.data, onJob);
    const read = (json: string | null) => {
      if (!json) return;
      try { deliver(JSON.parse(json), onJob); } catch { /* Ignore invalid local state. */ }
    };
    try { read(localStorage.getItem(key)); } catch { /* BroadcastChannel still works. */ }
    window.addEventListener('storage', event => { if (event.key === key) read(event.newValue); });
    return {
      async send(job) {
        try { localStorage.setItem(key, JSON.stringify(job)); } catch { /* BroadcastChannel still works. */ }
        channel?.postMessage(job);
        return job;
      },
      async captures() { return new Map(); },
    };
  }

  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient(url, publicKey);
  const { data: { session } } = await client.auth.getSession();
  if (!session) {
    const { error } = await client.auth.signInAnonymously();
    if (error) {
      setState('Cloud unavailable');
      throw new Error(`Supabase sign-in failed: ${error.message}`);
    }
  }

  const restore = async () => {
    const { data, error } = await client.from('demo_commands').select('payload').order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error) setState('Cloud unavailable');
    else deliver(data?.payload, onJob);
  };
  client.channel('shelfscan-market07')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'demo_commands' }, event => deliver(event.new.payload, onJob))
    .subscribe(status => {
      setState(status === 'SUBSCRIBED' ? 'Supabase live' : 'Realtime disconnected');
      if (status === 'SUBSCRIBED') void restore();
    });
  await restore();

  return {
    async send(job) {
      const { data, error } = await client.rpc('start_demo_job', { request: job });
      if (error) throw new Error(error.message);
      if (!valid(data)) throw new Error('Unexpected Supabase response');
      return data;
    },
    async captures() {
      const { data, error } = await client.from('captures').select('frame_id, object_path').order('created_at', { ascending: false }).limit(100);
      if (error || !data) return new Map();
      const latest = new Map<string, string>();
      for (const item of data) if (!latest.has(item.frame_id)) latest.set(item.frame_id, item.object_path);
      const signed = await Promise.all([...latest].map(async ([id, key]) => {
        const { data } = await client.storage.from('frames').createSignedUrl(key, 3600);
        return data ? [id, data.signedUrl] as const : undefined;
      }));
      return new Map(signed.filter(row => row !== undefined));
    },
  };
}
