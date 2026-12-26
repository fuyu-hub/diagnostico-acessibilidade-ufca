import { useMemo } from 'react';
import { IconArrowDown, IconArrowUp, IconArrowsSort, IconChevronDown, IconChevronRight, IconDots, IconFilter, IconPlus } from '@tabler/icons-react';
import { criarItem, gruposDaSecao, moverGrupo, moverItem, moverSecao, mudarSecao, nomeDaSecao, removerSecao, renomearGrupo } from '../edicao';
import { Botao, BotaoIcone, Menu, Selo } from '../pecas';
import { ir } from '../rota';
import { useCelular, usePerguntar } from '../uso';

const MARCA = { criada: ['Nova', 'verde'], alterada: ['Alterada', 'azul'] };

/** Uma pergunta na lista. Usada nas seções, na busca e nas triagens. */
export function LinhaPergunta({ item, numero, marca, onAbrir, desligada }) {
  const triagem = item.tipo === 'triagem';
  const dentro = (
    <>
      {!triagem && <span className="p-numero">{numero}</span>}
      <span className="p-texto">
        <span>{item.pergunta || <em>Sem texto</em>}</span>
        {(triagem || marca) && <span className="selos">{triagem && <Selo icone={IconFilter}>Triagem</Selo>}{marca && <Selo tom={MARCA[marca][1]}>{MARCA[marca][0]}</Selo>}</span>}
      </span>
    </>
  );
  if (desligada) return <div className="pergunta" style={{ flex: 1 }}>{dentro}</div>;
  return <button type="button" className="pergunta" onClick={onAbrir}>{dentro}<IconChevronRight size={18} aria-hidden="true" /></button>;
}

export const useNumeros = conteudo => useMemo(() => new Map(conteudo.itens.filter(i => i.tipo === 'tecnico').map((i, k) => [i.id, k + 1])), [conteudo]);

export function ListaSecoes({ conteudo, mudancas, atual, onAbrir }) {
  const celular = useCelular();
  return conteudo.secoes.map(s => {
    const n = mudancas.filter(m => m.secaoId === s.id).length;
    return (
      <button key={s.id} type="button" aria-current={s.id === atual ? 'true' : undefined} onClick={() => onAbrir(s.id)}>
        <span>{s.nome}{n > 0 && <span className="mudou">{n} {n === 1 ? 'mudança' : 'mudanças'}</span>}</span>
        <small>{conteudo.itens.filter(i => i.secaoId === s.id && i.tipo === 'tecnico').length}<span className="so-leitor"> perguntas</span></small>
        {celular && <IconChevronRight size={18} aria-hidden="true" />}
      </button>
    );
  });
}

/** Grupos e perguntas de uma seção. `abertos`: chaves "seção|grupo" abertas, guardadas pela tela de cima. */
export function Secao({ conteudo, secao, mudancas, abertos, onAbertos, ordenando, onOrdenar, onMudar, onSecao, comTitulo }) {
  const perguntar = usePerguntar();
  const celular = useCelular();
  const numeros = useNumeros(conteudo);
  const posicao = conteudo.secoes.indexOf(secao);
  const grupos = gruposDaSecao(conteudo, secao.id);
  const marcas = new Map(mudancas.map(m => [m.chave, m.tipo]));
  const chave = g => `${secao.id}|${g}`;
  // Sem escolha ainda, o primeiro grupo já vem aberto
  const aberto = (g, k) => abertos[chave(g)] ?? k === 0;
  const alternar = (g, k) => onAbertos({ ...abertos, [chave(g)]: !aberto(g, k) });

  function novaPergunta(subgrupo, tipo) {
    const { conteudo: novo, id } = criarItem(conteudo, { secaoId: secao.id, subgrupo, tipo });
    onMudar(novo);
    onAbertos({ ...abertos, [chave(subgrupo)]: true });
    ir('checklist', 'pergunta', id);
  }

  async function novoGrupo() {
    const nome = await perguntar({ titulo: 'Novo grupo', campo: 'Nome do grupo', ajuda: 'O grupo começa com uma pergunta, que você escreve em seguida.', confirmar: 'Criar e escrever a pergunta' });
    if (nome) novaPergunta(nome, 'tecnico');
  }

  async function renomear(de) {
    const para = await perguntar({ titulo: 'Renomear grupo', campo: 'Nome do grupo', valor: de, confirmar: 'Renomear' });
    if (!para || para === de) return;
    if (grupos.includes(para) && !(await perguntar({ titulo: 'Juntar os grupos?', texto: `Já existe o grupo “${para}” nesta seção. As perguntas dos dois ficam em um só.`, confirmar: 'Juntar' }))) return;
    onAbertos({ ...abertos, [chave(para)]: aberto(de, grupos.indexOf(de)) });
    onMudar(renomearGrupo(conteudo, secao.id, de, para));
  }

  async function renomearSecao() {
    const nome = await perguntar({ titulo: 'Renomear seção', campo: 'Nome no app', valor: nomeDaSecao(secao), ajuda: 'O número é colocado sozinho.', confirmar: 'Renomear' });
    if (nome) onMudar(mudarSecao(conteudo, secao.id, { nome }));
  }

  async function nomeNosRelatorios() {
    const nome = await perguntar({ titulo: 'Nome no PDF e no Excel', campo: 'Nome nos relatórios', valor: secao.categoria ?? '', podeVazio: true, ajuda: `Deixe vazio para usar “${nomeDaSecao(secao)}”.`, confirmar: 'Salvar' });
    if (nome !== null) onMudar(mudarSecao(conteudo, secao.id, { categoria: nome || undefined }));
  }

  const mover = (nome, primeiro, ultimo, fazer) => (
    <span className="mover-botoes">
      {celular ? (
        <>
          <Botao icone={IconArrowUp} aria-label={`Subir ${nome}`} disabled={primeiro} onClick={() => fazer(-1)}>Subir</Botao>
          <Botao icone={IconArrowDown} aria-label={`Descer ${nome}`} disabled={ultimo} onClick={() => fazer(1)}>Descer</Botao>
        </>
      ) : (
        <>
          <BotaoIcone nome={`Subir ${nome}`} icone={IconArrowUp} disabled={primeiro} onClick={() => fazer(-1)} />
          <BotaoIcone nome={`Descer ${nome}`} icone={IconArrowDown} disabled={ultimo} onClick={() => fazer(1)} />
        </>
      )}
    </span>
  );

  return (
    <div className="grupos">
      <div className="barra-secao">
        {comTitulo && <h2 id="titulo-secao">{secao.nome}</h2>}
        {ordenando ? <Botao tipo="principal" onClick={() => onOrdenar(false)}>Concluir a ordem</Botao> : (
          <>
            {grupos.length > 0 && <Botao icone={IconArrowsSort} onClick={() => onOrdenar(true)}>Reordenar</Botao>}
            <Botao icone={IconPlus} onClick={novoGrupo}>Novo grupo</Botao>
            <Menu nome="Opções da seção" icone={IconDots} soIcone itens={[
              { nome: 'Renomear', fazer: renomearSecao },
              { nome: 'Nome no PDF e no Excel', fazer: nomeNosRelatorios },
              { nome: 'Subir a seção', desligado: posicao === 0, fazer: () => onMudar(moverSecao(conteudo, secao.id, -1)) },
              { nome: 'Descer a seção', desligado: posicao === conteudo.secoes.length - 1, fazer: () => onMudar(moverSecao(conteudo, secao.id, 1)) },
              grupos.length === 0 && conteudo.secoes.length > 1 && { nome: 'Remover seção vazia', perigo: true, fazer: () => { onMudar(removerSecao(conteudo, secao.id)); onSecao(null); } },
            ]} />
          </>
        )}
      </div>
      {ordenando && <p className="apoio">Use as setas para mudar a ordem dos grupos e das perguntas abertas. As outras ações voltam quando você concluir.</p>}
      {grupos.length === 0 && <section className="bloco"><h3>Esta seção está vazia</h3><p>Crie um grupo ou traga perguntas de outra seção. Ela não pode ser publicada vazia.</p></section>}

      {grupos.map((g, k) => {
        const itens = conteudo.itens.filter(i => i.secaoId === secao.id && i.subgrupo === g);
        const expandido = aberto(g, k);
        const n = mudancas.filter(m => m.secaoId === secao.id && m.grupo === g).length;
        return (
          <section key={g} className="grupo" aria-label={g}>
            <div className="grupo-topo">
              <h3>
                <button type="button" aria-expanded={expandido} onClick={() => alternar(g, k)}>
                  {expandido ? <IconChevronDown size={18} aria-hidden="true" /> : <IconChevronRight size={18} aria-hidden="true" />}
                  <span className="grupo-nome"><span>{g}</span>{!expandido && n > 0 && <Selo tom="azul">{n} {n === 1 ? 'mudança' : 'mudanças'}</Selo>}<small>{itens.length} {itens.length === 1 ? 'item' : 'itens'}</small></span>
                </button>
              </h3>
              {ordenando ? (
                <>
                  <BotaoIcone nome={`Subir o grupo ${g}`} icone={IconArrowUp} disabled={k === 0} onClick={() => onMudar(moverGrupo(conteudo, secao.id, g, -1))} />
                  <BotaoIcone nome={`Descer o grupo ${g}`} icone={IconArrowDown} disabled={k === grupos.length - 1} onClick={() => onMudar(moverGrupo(conteudo, secao.id, g, 1))} />
                </>
              ) : <Menu nome={`Opções do grupo ${g}`} icone={IconDots} soIcone itens={[{ nome: 'Renomear', fazer: () => renomear(g) }, { nome: 'Nova triagem', fazer: () => novaPergunta(g, 'triagem') }]} />}
            </div>
            {expandido && (
              <div className="grupo-corpo">
                <ul className="lista">
                  {itens.map((i, p) => {
                    const linha = { item: i, numero: numeros.get(i.id), marca: marcas.get(`item:${i.id}`) };
                    return (
                      <li key={i.id}>
                        {ordenando
                          ? <div className="mover"><LinhaPergunta {...linha} desligada />{mover(i.tipo === 'triagem' ? `a triagem ${i.pergunta}` : `a pergunta ${linha.numero}`, p === 0, p === itens.length - 1, passo => onMudar(moverItem(conteudo, i.id, passo)))}</div>
                          : <LinhaPergunta {...linha} onAbrir={() => ir('checklist', 'pergunta', i.id)} />}
                      </li>
                    );
                  })}
                </ul>
                {!ordenando && <div className="grupo-acoes"><Botao tipo="texto" icone={IconPlus} onClick={() => novaPergunta(g, 'tecnico')}>Nova pergunta</Botao></div>}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
