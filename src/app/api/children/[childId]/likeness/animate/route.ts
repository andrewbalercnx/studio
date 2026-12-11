import { animateAvatar, getPeopleDeps } from '@/server/characters';
import { withRoute } from '@/server/http';

/** POST /api/children/{childId}/likeness/animate — make the dance from the current avatar again. */
export const POST = withRoute<'user', undefined, { childId: string }>({ auth: 'user', name: 'children.likeness.animate' }, async ({ user, params }) =>
  animateAvatar(await getPeopleDeps(), user, params.childId)
);
