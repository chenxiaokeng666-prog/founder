// One business as the page uses it: the loaded record plus every action on it (start, stop, say yes, change a limit).
// The buttons, the right-click menus and the command palette all call these, so each action is defined once.
import {useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {call, money, nJobs, SPEND_LABEL} from './client.js';

export function createBusinessResource(fetchBusiness) {
  let state = {status: 'loading', data: null, error: ''};
  let request = 0;
  const listeners = new Set();
  const publish = (next) => {
    state = next;
    listeners.forEach((listener) => listener());
  };
  return {
    getSnapshot: () => state,
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    load: async () => {
      const current = ++request;
      publish({status: 'loading', data: state.data, error: ''});
      let data;
      try {
        data = await fetchBusiness();
      } catch (error) {
        if (current !== request) return null;
        const message = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
        publish(state.data === null
          ? {status: 'error', data: null, error: message}
          : {status: 'success', data: state.data, error: message});
        return state;
      }
      if (current !== request) return null;
      publish({status: 'success', data, error: ''});
      return state;
    },
    cancel: () => { request += 1; },
  };
}

export function useBusiness(id, {say, onChange}) {
  const [busy, setBusy] = useState(false);
  const resource = useMemo(() => createBusinessResource(() => call('/api/businesses/' + id)), [id]);
  const {data: d, status: loadStatus, error: loadError} = useSyncExternalStore(resource.subscribe, resource.getSnapshot, resource.getSnapshot);
  const sayRef = useRef(say);
  sayRef.current = say;
  const load = useCallback(async () => {
    const result = await resource.load();
    if (result?.data && result.error) sayRef.current(result.error);
  }, [resource]);
  useEffect(() => {
    load();
    return () => resource.cancel();
  }, [load, resource]);
  const refresh = async () => { await load(); onChange(); };

  // Several calls in a row, one message at the end.
  const run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); say(ok); } catch (x) { say(x.message); } finally { await refresh(); setBusy(false); }
  };
  // One call. The server's note or a failed job changes what the owner is told.
  const act = async (url, method, body, ok) => {
    setBusy(true);
    try {
      const j = await call(url, method, body);
      say(j.note ? ok + '. ' + j.note : j.status === 'failed' ? 'It did not work. Open the job to see why.' : ok);
      await refresh();
      return true;
    } catch (x) { say(x.message); return false; } finally { setBusy(false); }
  };

  const base = '/api/businesses/' + id;
  return {
    d, busy, load, loadStatus, loadError, run, act,
    start: () => act(base + '/start', 'POST', {}, 'Started'),
    stop: () => act(base + '/stop', 'POST', {}, 'Stopped. Nothing else will happen.'),
    approve: (w) => act('/api/work/' + w.id + '/approve', 'POST', {hash: w.hash}, 'You said yes'),
    // Stops at the first refusal, and says how many were already approved before it, so the owner knows what went through.
    yesAll: (waiting) => run(async () => {
      let done = 0;
      for (const w of waiting) {
        try { await call('/api/work/' + w.id + '/approve', 'POST', {hash: w.hash}); done += 1; } catch (x) {
          throw new Error(done ? `You said yes to ${nJobs(done)} of ${nJobs(waiting.length)}. The rest did not go through: ${x.message}` : x.message);
        }
      }
    }, `You said yes to ${nJobs(waiting.length)}`),
    setCap: (k, v) => act(base + '/caps', 'PUT', {...d.caps, [k]: v}, `${SPEND_LABEL[k]} limit is now ${money(v)} a month`),
  };
}
