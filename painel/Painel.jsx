import { useEffect, useState } from 'react';
import { ehDaEquipe, observarSessao, sair } from './nuvem';
import Entrar from './Entrar';
import Equipe from './Equipe';
import { ProvedorPergunta } from './pecas';

/** Decide entre a entrada e a área da equipe. Só passa quem está cadastrado em `equipe`. */
export default function Painel() {
  const [estado, setEstado] = useState('verificando'); // verificando | fora | dentro
  const [aviso, setAviso] = useState('');

  useEffect(() => observarSessao(async usuario => {
    if (!usuario) {
      setEstado('fora');
      return;
    }
    setAviso('');
    setEstado('verificando');
    try {
      if (await ehDaEquipe(usuario.uid)) {
        setEstado('dentro');
        return;
      }
      setAviso('Esta conta não tem acesso ao painel.');
    } catch {
      setAviso('Não foi possível conferir o acesso. Verifique a internet e entre de novo.');
    }
    sair();
  }), []);

  if (estado === 'verificando') return <p className="centro" role="status">Carregando…</p>;
  return estado === 'dentro' ? <ProvedorPergunta><Equipe /></ProvedorPergunta> : <Entrar aviso={aviso} />;
}
