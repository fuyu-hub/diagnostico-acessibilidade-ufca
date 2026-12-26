import { useState } from 'react';
import { IconAlertTriangle, IconCheck, IconMoon, IconSun } from '@tabler/icons-react';
import { entrar, pedirNovaSenha } from './nuvem';
import { mudarAparencia, useAparencia } from './aparencia';
import { Alterna, Aviso, Botao, Marcar } from './pecas';

const ERROS = {
  'auth/network-request-failed': 'Sem conexão com a internet. Tente de novo.',
  'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
  'auth/invalid-email': 'Confira o e-mail digitado.',
};

export default function Entrar({ aviso }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState(aviso ? { erro: true, texto: aviso } : null);
  const { emUso } = useAparencia();

  async function enviar(e) {
    e.preventDefault();
    setOcupado(true);
    setMensagem(null);
    try {
      await entrar(email.trim(), senha);
    } catch (err) {
      setMensagem({ erro: true, texto: ERROS[err.code] ?? 'E-mail ou senha incorretos.' });
      setOcupado(false);
    }
  }

  async function esqueci() {
    if (!email.trim()) {
      setMensagem({ erro: true, texto: 'Digite o e-mail para receber o link.' });
      return;
    }
    try {
      await pedirNovaSenha(email.trim());
    } catch (err) {
      if (ERROS[err.code]) {
        setMensagem({ erro: true, texto: ERROS[err.code] });
        return;
      }
    }
    // A mesma resposta exista ou não a conta, para não revelar quais e-mails têm acesso
    setMensagem({ texto: 'Se este e-mail tiver acesso, chegará um link para criar outra senha.' });
  }

  return (
    <main className="entrada">
      <form onSubmit={enviar}>
        <div className="marca">
          <img src="/favicon.svg" alt="" width="52" height="52" />
          <div><h1>Painel da equipe</h1><p className="apoio">Caminho Acessível</p></div>
        </div>
        <div role="alert" className={mensagem ? undefined : 'so-leitor'}>{mensagem && <Aviso tom={mensagem.erro ? 'verm' : 'verde'} icone={mensagem.erro ? IconAlertTriangle : IconCheck}>{mensagem.texto}</Aviso>}</div>
        <div className="campo">
          <label htmlFor="email">E-mail</label>
          <input id="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="senha">Senha</label>
          <input id="senha" type={mostrar ? 'text' : 'password'} autoComplete="current-password" required value={senha} onChange={e => setSenha(e.target.value)} />
          <Marcar checked={mostrar} onChange={e => setMostrar(e.target.checked)}>Mostrar a senha</Marcar>
        </div>
        <button type="submit" className="principal cheio" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
        <Botao tipo="texto" cheio onClick={esqueci}>Esqueci a senha</Botao>
      </form>
      <Alterna rotulo="Tema" opcoes={[['claro', 'Claro', IconSun], ['escuro', 'Escuro', IconMoon]]} valor={emUso} onMudar={tema => mudarAparencia({ tema })} />
    </main>
  );
}
