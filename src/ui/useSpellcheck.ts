import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { getSpellSnapshot, prepareSpellcheck, subscribeSpell } from '../app/spell.ts';
import { useApp } from '../app/useApp.ts';

export function useSpellcheck() {
  const enabled = useApp((state) => state.settings.spellcheck);
  const customWords = useApp((state) => state.settings.customWords);
  const snapshot = useSyncExternalStore(subscribeSpell, getSpellSnapshot, getSpellSnapshot);

  useEffect(() => {
    if (!enabled) return;
    void prepareSpellcheck(customWords);
  }, [enabled, customWords]);

  return useMemo(() => {
    if (!enabled || !snapshot.ready || !snapshot.checker) return null;
    return { checker: snapshot.checker, revision: snapshot.revision };
  }, [enabled, snapshot]);
}
