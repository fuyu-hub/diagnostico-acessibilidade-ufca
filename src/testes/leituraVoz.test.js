import { describe, it, expect } from 'vitest';
import { emFrases, opcoesDeVoz } from '../utilitarios/leituraVoz.js';

describe('Leitura em voz alta', () => {
  it('divide em frases sem quebrar medidas', () => {
    expect(emFrases('A largura é de 1,20 m? (Recomendável 1.50 m.) Meça no ponto mais estreito. Anote.\nFim'))
      .toEqual(['A largura é de 1,20 m? (Recomendável 1.50 m.) Meça no ponto mais estreito.', 'Anote.', 'Fim']);
  });

  it('dá nomes curtos às vozes, numera as repetidas e avisa as que usam internet', () => {
    const voz = (name, extra) => ({ name, voiceURI: name + (extra?.id ?? ''), lang: 'pt-BR', localService: true, ...extra });
    expect(opcoesDeVoz([
      voz('Microsoft Maria - Portuguese (Brazil)'),
      voz('Microsoft Francisca Online (Natural) - Portuguese (Brazil)', { localService: false }),
      voz('Microsoft Raquel Online (Natural) - Portuguese (Portugal)', { lang: 'pt-PT', localService: false }),
      voz('Português Brasil', { id: 1 }), voz('Português Brasil', { id: 2 }),
    ]).map(o => o.rotulo)).toEqual(['Maria', 'Francisca, usa internet', 'Raquel (Portugal), usa internet', 'Português Brasil 1', 'Português Brasil 2']);
  });
});
