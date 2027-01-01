import { useEffect, useState } from 'react';
import { api, type Schemas } from './api';
import { pb } from './pb';

type Me = Schemas['Me'];
const NOBODY: Me = { admin: false, department: '' };

// One /me call per signed-in user, not one per page: every page's top bar asks.
let cached: { userId: string; me: Promise<Me> } | null = null;

function fetchMe(): Promise<Me> {
  const userId = pb.authStore.record?.id ?? '';
  if (cached?.userId !== userId) {
    const me = api.get('/me').catch((e) => {
      console.error('/me', e);
      cached = null; // ask again on the next page
      return NOBODY;
    });
    cached = { userId, me };
  }
  return cached.me;
}

/** What the server says the user is beyond their role: an admin (ADMIN_EMAILS), the head of a department. It only decides which links to show. */
export function useMe(): Me {
  const [me, setMe] = useState(NOBODY);
  useEffect(() => {
    let live = true;
    fetchMe().then((m) => live && setMe(m));
    return () => {
      live = false;
    };
  }, []);
  return me;
}
