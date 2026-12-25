import { useCallback, useEffect, useRef, useState } from 'react';
import dados10 from '../../src/dados/checklist.json';
import { registrarChecklist } from '../../src/dados/checklist';
import { juntarHistorico } from '../edicao';
import { Conflito, descartarRascunho, lerRascunho, lerVersoes, salvarRascunho } from '../nuvem';

const ESPERA = 1500;

/**
 * Rascunho do checklist: carrega, guarda sozinho pouco depois de cada mudança e acusa quando
 * outra aba salvou antes. `estado`: salvo | salvando | pendente | erro | conflito.
 */
export function useRascunho() {
  const [carga, setCarga] = useState(null); // { atual, versoes, publicado }
  const [falha, setFalha] = useState('');
  const [conteudo, setConteudo] = useState(null);
  const [estado, setEstado] = useState('salvo');
  const [existe, setExiste] = useState(false);
  const ref = useRef({ conteudo: null, revisao: 0, base: '1.0', sujo: false, gravando: null, timer: null });

  const carregar = useCallback(async () => {
    clearTimeout(ref.current.timer);
    setFalha('');
    setCarga(null);
    try {
      const [{ atual, versoes }, rascunho] = await Promise.all([lerVersoes(), lerRascunho()]);
      versoes.forEach(v => registrarChecklist(v.conteudo, v.versao));
      const todas = [{ versao: '1.0', resumo: 'Versão que vai dentro do app.', publicadaEm: '', conteudo: dados10 }, ...versoes];
      const publicado = juntarHistorico(todas.find(v => v.versao === (atual ?? '1.0')).conteudo, todas.map(v => v.conteudo));
      const inicial = rascunho ? juntarHistorico(rascunho.conteudo, todas.map(v => v.conteudo)) : publicado;
      Object.assign(ref.current, { conteudo: inicial, revisao: rascunho?.revisao ?? 0, base: rascunho?.base ?? atual ?? '1.0', sujo: false });
      setConteudo(inicial);
      setExiste(Boolean(rascunho));
      setEstado('salvo');
      setCarga({ atual, versoes: todas, publicado, base: ref.current.base });
    } catch {
      setFalha('Não foi possível carregar o checklist. Verifique a internet e tente de novo.');
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  /** Grava o que falta. Devolve se ficou tudo salvo. */
  const salvar = useCallback(async () => {
    const r = ref.current;
    clearTimeout(r.timer);
    if (r.gravando) await r.gravando;
    if (!r.sujo) return true;
    r.sujo = false;
    setEstado('salvando');
    r.gravando = salvarRascunho(r.conteudo, r.base, r.revisao).then(
      revisao => { r.revisao = revisao; setExiste(true); setEstado(r.sujo ? 'pendente' : 'salvo'); return true; },
      err => { r.sujo = true; setEstado(err instanceof Conflito ? 'conflito' : 'erro'); return false; },
    );
    const ok = await r.gravando;
    r.gravando = null;
    return ok && !r.sujo;
  }, []);

  const mudar = useCallback(novo => {
    const r = ref.current;
    if (novo === r.conteudo) return;
    r.conteudo = novo;
    r.sujo = true;
    setConteudo(novo);
    setEstado(e => (e === 'conflito' ? e : 'pendente'));
    clearTimeout(r.timer);
    r.timer = setTimeout(salvar, ESPERA);
  }, [salvar]);

  const descartar = useCallback(async () => {
    clearTimeout(ref.current.timer);
    if (ref.current.gravando) await ref.current.gravando;
    ref.current.sujo = false;
    await descartarRascunho();
    await carregar();
  }, [carregar]);

  const pendente = estado !== 'salvo';
  useEffect(() => {
    if (!pendente) return undefined;
    const avisar = e => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [pendente]);
  useEffect(() => () => clearTimeout(ref.current.timer), []);

  return { carga, falha, conteudo, estado, pendente, existe, mudar, salvar, descartar, carregar };
}
