# Horas Trabalhadas

App de controle de horas com fechamento **26 → 25**, feriados nacionais brasileiros calculados automaticamente e importação de relatórios XLSX.

## ✨ Funcionalidades

- **Período de fechamento 26 → 25** — navegação mês a mês (ex: 26 Mar → 25 Abr)
- **Calendário semanal** com totais de Esperado · Trabalhado · Diferença por semana e por mês
- **Feriados nacionais automáticos** — calcula feriados fixos e móveis (Páscoa, Carnaval, Sexta-feira Santa, Corpus Christi) para qualquer ano via algoritmo de Meeus/Jones/Butcher
- **Padrão 8h em dias úteis** — já vem preenchido, só ajusta se trabalhou a mais ou a menos
- **Input em HH:MM** — aceita `8:30`, `8h30`, `8h`, `8`, `8.5`
- **Importação de XLSX** — lê relatórios no formato `timesheet_report_from_AAAA_MM_DD_to_AAAA_MM_DD.xlsx` e preenche automaticamente os dias com horas > 0
- **Cálculo de salário** — valor/hora × horas trabalhadas (com máscara R$ e botão de ocultar/mostrar)
- **Persistência local** — tudo salvo no `localStorage` do navegador

## 🚀 Como usar

### Opção 1 — Arquivo standalone (mais fácil)

Baixe o arquivo [`dist/Horas_Trabalhadas.html`](dist/Horas_Trabalhadas.html) e abra com duplo clique. Funciona offline, sem servidor, sem instalação.

### Opção 2 — GitHub Pages

Acesse direto pelo navegador:
`https://bobee-dev.github.io/horas-trabalhadas-dev/dist/Horas_Trabalhadas.html`

> Requer que GitHub Pages esteja ativado em Settings → Pages → Branch `main` / root

### Opção 3 — Rodando o código fonte

```bash
cd app
python -m http.server 5173
```
Abra `http://localhost:5173` no navegador.

## 📥 Importando o XLSX

1. Clique em **📥 Importar XLSX** no topo
2. Selecione um arquivo no padrão `timesheet_report_from_AAAA_MM_DD_to_AAAA_MM_DD.xlsx`
3. Dias com horas > 0 serão preenchidos; dias zerados mantêm o padrão (8h útil / 0h fds/feriado)

O parser reconhece:
- **Cabeçalhos** no formato `Thu 26-Mar`, `Fri 27-Mar`...
- **Valores decimais** (ex: `8.309722`) ou **formato "Xh Ym"** (ex: `8h 19m`)
- **Detecção automática de ano** (testa ano de referência ±2 validando dia da semana)
- **Virada de ano** (quando o mês retrocede)

## 🎨 Código de cores

| Cor | Significado |
|-----|-------------|
| 🟢 Verde | Dia trabalhado (≥ 8h) |
| 🟠 Laranja | Dia parcial (< 8h) |
| 🔴 Vermelho | Feriado nacional |
| 🟡 Amarelo sutil | Fim de semana |
| ⚪ Tracejado | Fora do período 26→25 |

## 📁 Estrutura

```
.
├── app/                          # Código fonte
│   ├── index.html                # Entrypoint (carrega CDN + scripts)
│   ├── app.js                    # Componente React + lógica
│   ├── holidays.js               # Cálculo de feriados brasileiros
│   └── styles.css                # Estilos (tema escuro)
├── dist/
│   └── Horas_Trabalhadas.html    # Build standalone (tudo inline, ~4 MB)
└── README.md
```

## 💾 Persistência

Os dados ficam no `localStorage` do navegador sob 3 chaves:

- `horas_trabalhadas_v2` — overrides de horas por dia (JSON)
- `valor_hora_v1` — valor da hora em reais
- `valores_visiveis_v1` — preferência de ocultar valores

**Atenção:**
- Cada navegador e cada caminho de arquivo têm seu próprio storage
- **Não renomear nem mover** o `.html` depois de começar a usar (ou os dados ficam associados ao caminho antigo)
- Limpar dados do site no navegador apaga tudo

## 🔧 Stack

- **React 18** (UMD via CDN no modo dev; inline no build)
- **Babel Standalone** — compila JSX em runtime
- **SheetJS (xlsx 0.20.1)** — leitor de XLSX
- Vanilla CSS (sem Tailwind/bundler)

Sem build step, sem `npm install`. O arquivo standalone é gerado por um script Python simples que concatena CDN libs + código.

## 🇧🇷 Feriados incluídos

Feriados **nacionais** brasileiros:

- 01/01 — Confraternização Universal
- Carnaval (segunda e terça) — móvel
- Sexta-feira Santa — móvel
- 21/04 — Tiradentes
- 01/05 — Dia do Trabalho
- Corpus Christi — móvel (facultativo)
- 07/09 — Independência do Brasil
- 12/10 — Nossa Senhora Aparecida
- 02/11 — Finados
- 15/11 — Proclamação da República
- 20/11 — Consciência Negra
- 25/12 — Natal

> Feriados estaduais/municipais não estão incluídos. Para adicionar, edite [app/holidays.js](app/holidays.js).

## 📝 Licença

Uso pessoal. Sem garantias.
