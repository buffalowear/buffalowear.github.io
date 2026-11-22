'use client';
import { useEffect, useState } from 'react';
import type { Fonte } from '@/lib/tipos';
import { pref } from './local';
import { supa } from './supabase';

let memoria: Fonte[] | null = null;

/** Lista das fontes de estudo (nome e cor), guardada no aparelho para uso offline. */
export function useFontes(): Fonte[] {
  const [fontes, setFontes] = useState<Fonte[]>(() => memoria || pref.ler<Fonte[]>('fontes', []));
  useEffect(() => {
    if (memoria || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    supa().from('fontes').select('*').order('ordem').then(({ data }) => {
      if (data && data.length) { memoria = data as Fonte[]; pref.gravar('fontes', data); setFontes(memoria); }
    });
  }, []);
  return fontes;
}
