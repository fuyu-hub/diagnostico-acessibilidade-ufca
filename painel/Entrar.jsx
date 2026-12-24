import { useState } from 'react';
import { entrar, pedirNovaSenha } from './nuvem';

const ERROS = {
  'auth/network-request-failed': 'Sem conexão com a internet. Tente de novo.',
  'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
  'auth/invalid-email': 'Confira o e-mail digitado.',
};

export default function Entrar({ aviso }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState(aviso ? { erro: true, texto: aviso } : null);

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
      setMensagem({ erro: true, texto: 'Digite o e-mail acima para receber o link.' });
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
        <img src="/favicon.svg" alt="" width="48" height="48" />
        <h1>Painel da equipe</h1>
        <p className="apoio">Caminho Acessível</p>
        <label htmlFor="email">E-mail</label>
        <input id="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        <label htmlFor="senha">Senha</label>
        <input id="senha" type="password" autoComplete="current-password" required value={senha} onChange={e => setSenha(e.target.value)} />
        <p role="alert" className={mensagem?.erro ? 'erro' : 'apoio'}>{mensagem?.texto}</p>
        <button className="principal" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
        <button type="button" className="texto" onClick={esqueci}>Esqueci a senha</button>
      </form>
    </main>
  );
}
