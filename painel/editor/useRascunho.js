import { useCallback, useEffect, useRef, useState } from 'react';
import dados10 from '../../src/dados/checklist.json';
import { registrarChecklist } from '../../src/dados/checklist';
import { juntarHistorico } from '../edicao';
import { registrarEdicoes } from '../historico';
import { Conflito, descartarRascunho, lerRascunho, lerVersoes, salvarRascunho } from '../nuvem';

const ESPERA = 1500;

/**
 * Rascunho do checklist: carrega quando a área é aberta, guarda sozinho pouco depois de cada
 * mudança e acusa quando outra aba salvou antes. `estado`: salvo | salvando | pendente | erro | conflito.
 * Fica na área da equipe, e não na tela do checklist: sair da tela não perde o que falta salvar.
 */
export function useRascunho(aberto) {
  const [carga, setCarga] = useState(null); // { atual, versoes, publicado, base }
  const [falha, setFalha] = useState('');
  const [conteudo, setConteudo] = useState(null);
  const [edicoes, setEdicoes] = useState([]);
  const [salvoEm, setSalvoEm] = useState('');
  const [estado, setEstado] = useState('salvo');
  const [existe, setExiste] = useState(false);
  // `registrado`: o conteúdo até onde o registro de edições já foi
  const ref = useRef({ conteudo: null, registrado: null, edicoes: [], revisao: 0, base: '1.0', sujo: false, gravando: null, timer: null });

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
      Object.assign(ref.current, {
        conteudo: inicial, registrado: inicial, edicoes: rascunho?.edicoes ?? [], revisao: rascunho?.revisao ?? 0, base: rascunho?.base ?? atual ?? '1.0', sujo: false,
      });
      setConteudo(inicial);
      setEdicoes(ref.current.edicoes);
      setSalvoEm(rascunho?.salvoEm ?? '');
      setExiste(Boolean(rascunho));
      setEstado('salvo');
      setCarga({ atual, versoes: todas, publicado, base: ref.current.base });
    } catch {
      setFalha('Não foi possível carregar o checklist. Verifique a internet e tente de novo.');
    }
  }, []);

  // Ao entrar na área, lê de novo, a não ser que haja algo aqui ainda não salvo
  useEffect(() => { if (aberto && !ref.current.sujo && !ref.current.gravando) carregar(); }, [aberto, carregar]);

  /** Grava o que falta. Devolve se ficou tudo salvo. */
  const salvar = useCallback(async () => {
    const r = ref.current;
    clearTimeout(r.timer);
    if (r.gravando) await r.gravando;
    if (!r.sujo) return true;
    r.sujo = false;
    setEstado('salvando');
    const alvo = r.conteudo;
    const registro = registrarEdicoes(r.edicoes, r.registrado, alvo);
    r.gravando = salvarRascunho(alvo, registro, r.base, r.revisao).then(
      revisao => {
        Object.assign(r, { revisao, edicoes: registro, registrado: alvo });
        setEdicoes(registro);
        setSalvoEm(new Date().toISOString());
        setExiste(true);
        setEstado(r.sujo ? 'pendente' : 'salvo');
        return true;
      },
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

  return { carga, falha, conteudo, edicoes, salvoEm, estado, pendente, existe, mudar, salvar, descartar, carregar };
}
