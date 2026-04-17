const { useState, useMemo, useEffect } = React;

const DIAS_SEMANA_CURTO = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const MESES_ABREV = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const MIN_POR_DIA = 8 * 60;       // 480 min
const MIN_POR_SEMANA = 40 * 60;   // 2400 min
const STORAGE_KEY = "horas_trabalhadas_v2";

// ---------- Utilidades de data ----------
function fmtISOd(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function parseISO(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() &&
         a.getMonth() === b.getMonth() &&
         a.getDate() === b.getDate();
}

function addDias(d, n) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

// Retorna segunda-feira da semana da data (Seg=0, Dom=6 nosso modelo)
function inicioSemanaSegunda(d) {
  const day = d.getDay(); // 0=Dom..6=Sáb
  const diff = day === 0 ? -6 : 1 - day;
  return addDias(d, diff);
}

// ---------- Utilidades de tempo (minutos) ----------
function parseTempo(str) {
  if (str == null || str === "") return null;
  const s = String(str).trim().toLowerCase().replace(",", ".");
  if (!s) return null;
  // formatos aceitos: "8:30", "8h30", "8h", "8:05", "8.5", "8"
  let m = s.match(/^(\d+)\s*[:h]\s*(\d{1,2})$/);
  if (m) return parseInt(m[1]) * 60 + parseInt(m[2]);
  m = s.match(/^(\d+)\s*h$/);
  if (m) return parseInt(m[1]) * 60;
  m = s.match(/^(\d+(?:\.\d+)?)$/);
  if (m) return Math.round(parseFloat(m[1]) * 60);
  return null;
}

function fmtHM(minutos) {
  if (minutos == null || isNaN(minutos)) return "0h00";
  const sinal = minutos < 0 ? "-" : "";
  const abs = Math.abs(minutos);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sinal}${h}h${String(m).padStart(2, "0")}`;
}

function fmtHMinput(minutos) {
  if (minutos == null) return "";
  const abs = Math.abs(minutos);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

// ---------- Período 26→25 ----------
function periodoDaData(d) {
  // Se dia <=25 → período termina no mês atual; senão começa no mês atual
  const dia = d.getDate();
  const mes = d.getMonth();
  const ano = d.getFullYear();
  if (dia <= 25) {
    return { ano, mesFim: mes };
  } else {
    return { ano: mes === 11 ? ano + 1 : ano, mesFim: mes === 11 ? 0 : mes + 1 };
  }
}

function intervaloPeriodo({ ano, mesFim }) {
  const fim = new Date(ano, mesFim, 25);
  const inicio = new Date(ano, mesFim - 1, 26);
  return { inicio, fim };
}

function rotuloPeriodo({ ano, mesFim }) {
  const { inicio, fim } = intervaloPeriodo({ ano, mesFim });
  return `26 ${MESES_ABREV[inicio.getMonth()]} → 25 ${MESES_ABREV[fim.getMonth()]} ${ano}`;
}

// Retorna os minutos efetivos do dia: override do usuário OU padrão (8h em dia útil, 0 em fds/feriado)
function minutosEfetivos(iso, data, feriadosMap, overrides) {
  if (iso in overrides) return overrides[iso];
  const dow = data.getDay();
  const ehFds = dow === 0 || dow === 6;
  const f = feriadosMap[iso];
  const ehFeriado = f && f.tipo !== "facultativo";
  if (ehFds || ehFeriado) return 0;
  return MIN_POR_DIA;
}

// ---------- Importação XLSX ----------
const MES_ENG = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const DOW_ENG = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function parseValorHoras(v) {
  if (v == null || v === "") return 0;
  if (typeof v === "number") return v; // decimal
  const s = String(v).trim();
  const m = /^(\d+)h\s*(\d+)m$/i.exec(s);
  if (m) return parseInt(m[1]) + parseInt(m[2]) / 60;
  const n = parseFloat(s.replace(",", "."));
  return isNaN(n) ? 0 : n;
}

function parseCabecalhoDia(header) {
  // Formato esperado: "Thu 26-Mar"
  const m = /^([A-Za-z]{3})\s+(\d{1,2})-([A-Za-z]{3})/.exec(String(header).trim());
  if (!m) return null;
  const dow = DOW_ENG[m[1]];
  const dia = parseInt(m[2]);
  const mes = MES_ENG[m[3]];
  if (dow == null || mes == null) return null;
  return { dow, dia, mes };
}

// Determina o ano mais provável para o primeiro cabeçalho dado um ano de referência
function inferirAno(primeiro, anoRef) {
  const candidatos = [anoRef, anoRef + 1, anoRef - 1, anoRef + 2, anoRef - 2];
  for (const y of candidatos) {
    const d = new Date(y, primeiro.mes, primeiro.dia);
    if (d.getMonth() === primeiro.mes && d.getDate() === primeiro.dia && d.getDay() === primeiro.dow) {
      return y;
    }
  }
  return anoRef;
}

async function importarXLSX(arquivo, anoRef) {
  const buf = await arquivo.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const nomeAba = wb.SheetNames[0];
  const sheet = wb.Sheets[nomeAba];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null });
  if (rows.length < 2) throw new Error("Planilha sem dados");
  const headers = rows[0];
  const dados = rows[1];

  // Encontrar primeira coluna-dia válida
  let primeiraCol = -1;
  let primeiroParsed = null;
  for (let c = 0; c < headers.length; c++) {
    const p = parseCabecalhoDia(headers[c]);
    if (p) { primeiraCol = c; primeiroParsed = p; break; }
  }
  if (primeiraCol === -1) throw new Error("Nenhuma coluna de dia reconhecida");

  let ano = inferirAno(primeiroParsed, anoRef);
  let prevMes = -1;
  const overrides = {};
  const datasImportadas = [];

  for (let c = primeiraCol; c < headers.length; c++) {
    const parsed = parseCabecalhoDia(headers[c]);
    if (!parsed) continue;
    if (prevMes !== -1 && parsed.mes < prevMes) ano += 1;
    prevMes = parsed.mes;
    const iso = `${ano}-${String(parsed.mes + 1).padStart(2, "0")}-${String(parsed.dia).padStart(2, "0")}`;
    const horas = parseValorHoras(dados?.[c]);
    if (!horas || horas <= 0) continue;
    const minutos = Math.round(horas * 60);
    overrides[iso] = minutos;
    datasImportadas.push({ iso, minutos });
  }

  return { overrides, datasImportadas, nomeAba };
}

// Gera os dias do período + preenchimento para fechar semanas completas
function semanasDoPeriodo({ ano, mesFim }) {
  const { inicio, fim } = intervaloPeriodo({ ano, mesFim });
  const primeiraSeg = inicioSemanaSegunda(inicio);
  // Última segunda até o fim
  const ultimaSeg = inicioSemanaSegunda(fim);
  const semanas = [];
  for (let cur = new Date(primeiraSeg); cur <= ultimaSeg; cur = addDias(cur, 7)) {
    const dias = [];
    for (let i = 0; i < 7; i++) {
      const d = addDias(cur, i);
      const dentroPeriodo = d >= inicio && d <= fim;
      dias.push({ data: d, iso: fmtISOd(d), dentro: dentroPeriodo });
    }
    semanas.push(dias);
  }
  return semanas;
}

// ---------- App ----------
function App() {
  const hoje = new Date();
  const [periodo, setPeriodo] = useState(() => periodoDaData(hoje));
  const [minutosPorDia, setMinutosPorDia] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [diaSelecionado, setDiaSelecionado] = useState(null);
  const [valorHora, setValorHora] = useState(() => {
    const raw = localStorage.getItem("valor_hora_v1");
    const n = raw ? parseFloat(raw) : 0;
    return isNaN(n) ? 0 : n;
  });
  const [valoresVisiveis, setValoresVisiveis] = useState(() => {
    return localStorage.getItem("valores_visiveis_v1") !== "0";
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(minutosPorDia));
  }, [minutosPorDia]);

  useEffect(() => {
    localStorage.setItem("valor_hora_v1", String(valorHora));
  }, [valorHora]);

  useEffect(() => {
    localStorage.setItem("valores_visiveis_v1", valoresVisiveis ? "1" : "0");
  }, [valoresVisiveis]);

  const feriadosMap = useMemo(() => {
    // Junta feriados de mesFim-1 e mesFim para cobrir transições de ano
    const { inicio, fim } = intervaloPeriodo(periodo);
    const anos = new Set([inicio.getFullYear(), fim.getFullYear()]);
    const m = {};
    anos.forEach((a) => Object.assign(m, getFeriadosMap(a)));
    return m;
  }, [periodo]);

  const feriadosAno = useMemo(() => getFeriadosNacionais(periodo.ano), [periodo.ano]);

  const semanas = useMemo(() => semanasDoPeriodo(periodo), [periodo]);

  const registrarTempo = (iso, minutos) => {
    setMinutosPorDia((prev) => {
      const next = { ...prev };
      if (minutos == null) delete next[iso];
      else next[iso] = minutos;
      return next;
    });
  };

  // Calcula para cada semana: esperado, trabalhado, saldo (apenas dias dentro do período)
  const semanasComTotais = useMemo(() => {
    return semanas.map((dias) => {
      let esperado = 0;
      let trabalhado = 0;
      dias.forEach(({ data, iso, dentro }) => {
        if (!dentro) return;
        const dow = data.getDay();
        const ehFds = dow === 0 || dow === 6;
        const f = feriadosMap[iso];
        const ehFeriado = f && f.tipo !== "facultativo";
        if (!ehFds && !ehFeriado) esperado += MIN_POR_DIA;
        trabalhado += minutosEfetivos(iso, data, feriadosMap, minutosPorDia);
      });
      return { dias, esperado, trabalhado, saldo: trabalhado - esperado };
    });
  }, [semanas, feriadosMap, minutosPorDia]);

  const totalMes = useMemo(() => {
    return semanasComTotais.reduce(
      (acc, s) => ({
        esperado: acc.esperado + s.esperado,
        trabalhado: acc.trabalhado + s.trabalhado,
        saldo: acc.saldo + s.saldo,
      }),
      { esperado: 0, trabalhado: 0, saldo: 0 }
    );
  }, [semanasComTotais]);

  const diasFeriadosNoPeriodo = useMemo(() => {
    const { inicio, fim } = intervaloPeriodo(periodo);
    return Object.values(feriadosMap).filter((f) => {
      const d = parseISO(f.data);
      return d >= inicio && d <= fim && f.tipo !== "facultativo" && d.getDay() !== 0 && d.getDay() !== 6;
    }).length;
  }, [feriadosMap, periodo]);

  const navegar = (delta) => {
    setPeriodo((p) => {
      let m = p.mesFim + delta;
      let a = p.ano;
      while (m < 0) { m += 12; a -= 1; }
      while (m > 11) { m -= 12; a += 1; }
      return { ano: a, mesFim: m };
    });
  };

  const resetarPeriodo = () => {
    if (!confirm("Voltar todos os dias deste período para o padrão (8h úteis, 0h fds/feriados)?")) return;
    const novo = { ...minutosPorDia };
    semanas.forEach((dias) => {
      dias.forEach(({ iso, dentro }) => { if (dentro) delete novo[iso]; });
    });
    setMinutosPorDia(novo);
  };

  const [importMsg, setImportMsg] = useState("");

  const handleUpload = async (e) => {
    const arquivo = e.target.files?.[0];
    e.target.value = ""; // permite reenviar o mesmo arquivo
    if (!arquivo) return;

    // Valida extensão
    if (!/\.xlsx$/i.test(arquivo.name)) {
      setImportMsg("Erro: só é permitido arquivo .xlsx");
      return;
    }

    // Valida padrão do nome: timesheet_report_from_YYYY_MM_DD_to_YYYY_MM_DD.xlsx
    const padrao = /^timesheet_report_from_\d{4}_\d{2}_\d{2}_to_\d{4}_\d{2}_\d{2}\.xlsx$/i;
    if (!padrao.test(arquivo.name)) {
      setImportMsg("Erro: nome do arquivo fora do padrão. Esperado: timesheet_report_from_AAAA_MM_DD_to_AAAA_MM_DD.xlsx");
      return;
    }

    try {
      const anoRef = intervaloPeriodo(periodo).inicio.getFullYear();
      const { overrides, datasImportadas } = await importarXLSX(arquivo, anoRef);
      if (datasImportadas.length === 0) {
        setImportMsg("Nenhum dia com horas > 0 encontrado no arquivo.");
        return;
      }
      setMinutosPorDia((prev) => ({ ...prev, ...overrides }));
      const primeira = datasImportadas[0].iso;
      const ultima = datasImportadas[datasImportadas.length - 1].iso;
      setImportMsg(`✓ Importadas ${datasImportadas.length} entradas (${primeira} → ${ultima})`);

      // Auto-navegar para o período da primeira data importada
      const dPrim = parseISO(primeira);
      setPeriodo(periodoDaData(dPrim));
    } catch (err) {
      setImportMsg("Erro: " + err.message);
    }
  };

  return (
    <div className="container">
      <header>
        <h1>⏱️ Horas Trabalhadas — Período 26 → 25</h1>
        <div className="controls">
          <button onClick={() => navegar(-1)}>‹ Anterior</button>
          <strong style={{ minWidth: 200, textAlign: "center" }}>{rotuloPeriodo(periodo)}</strong>
          <button onClick={() => navegar(1)}>Próximo ›</button>
          <button onClick={() => setPeriodo(periodoDaData(hoje))}>Hoje</button>
          <label className="btn-upload primary" title="Apenas timesheet_report_from_AAAA_MM_DD_to_AAAA_MM_DD.xlsx">
            📥 Importar XLSX
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleUpload}
              hidden
            />
          </label>
          <button onClick={resetarPeriodo}>Resetar período</button>
        </div>
      </header>

      {importMsg && (
        <div className={`import-msg ${importMsg.startsWith("Erro") ? "err" : "ok"}`} onClick={() => setImportMsg("")}>
          {importMsg} <span style={{ opacity: 0.6 }}>(clique para fechar)</span>
        </div>
      )}

      <div className="stats">
        <div className="stat-card neutral">
          <div className="label">Feriados no período</div>
          <div className="value">{diasFeriadosNoPeriodo}</div>
          <div className="sub">dias úteis excluídos</div>
        </div>
        <div className="stat-card neutral">
          <div className="label">Horas esperadas (mês)</div>
          <div className="value">{fmtHM(totalMes.esperado)}</div>
          <div className="sub">8h/dia · 40h/semana</div>
        </div>
        <div className="stat-card">
          <div className="label">Horas trabalhadas (mês)</div>
          <div className="value">{fmtHM(totalMes.trabalhado)}</div>
          <div className="sub">soma de cada dia</div>
        </div>
        <div className={`stat-card ${totalMes.saldo >= 0 ? "positive" : "negative"}`}>
          <div className="label">Diferença do mês</div>
          <div className="value">{totalMes.saldo >= 0 ? "+" : ""}{fmtHM(totalMes.saldo)}</div>
          <div className="sub">{totalMes.saldo >= 0 ? "acima" : "abaixo"} do esperado</div>
        </div>
        <div className="stat-card">
          <div className="label">
            Valor Hora (R$)
            <button
              className="eye-btn"
              onClick={() => setValoresVisiveis((v) => !v)}
              title={valoresVisiveis ? "Ocultar valores" : "Mostrar valores"}
            >
              {valoresVisiveis ? "🙈" : "👁️"}
            </button>
          </div>
          <div className="value">
            {valoresVisiveis ? (
              <input
                type="text"
                inputMode="numeric"
                value={valorHora > 0
                  ? valorHora.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
                  : ""}
                placeholder="R$ 0,00"
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "");
                  const centavos = digits ? parseInt(digits, 10) : 0;
                  setValorHora(centavos / 100);
                }}
                className="valor-hora-input"
              />
            ) : (
              <span className="oculto">R$ ••••••</span>
            )}
          </div>
          <div className="sub">preencha manualmente</div>
        </div>
        <div className="stat-card positive">
          <div className="label">Salário</div>
          <div className="value">
            {valoresVisiveis
              ? (valorHora * (totalMes.trabalhado / 60)).toLocaleString("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                })
              : <span className="oculto">R$ ••••••</span>}
          </div>
          <div className="sub">valor hora × horas trabalhadas</div>
        </div>
      </div>

      <div className="layout">
        <div className="panel">
          <h2><span>{rotuloPeriodo(periodo)}</span></h2>

          <TabelaSemanas
            semanas={semanasComTotais}
            feriadosMap={feriadosMap}
            minutosPorDia={minutosPorDia}
            hoje={hoje}
            periodo={periodo}
            diaSelecionado={diaSelecionado}
            onSelectDay={setDiaSelecionado}
          />

          <TotalizadorMes total={totalMes} />

          {diaSelecionado && (
            <DiaDetalhe
              iso={diaSelecionado}
              feriadosMap={feriadosMap}
              minutosPorDia={minutosPorDia}
              onRegistrar={registrarTempo}
            />
          )}

          <div className="legend">
            <div className="legend-item"><div className="legend-swatch" style={{ background: "#065f46" }}></div>Completo (≥8h)</div>
            <div className="legend-item"><div className="legend-swatch" style={{ background: "#92400e" }}></div>Parcial</div>
            <div className="legend-item"><div className="legend-swatch" style={{ background: "#b91c1c" }}></div>Feriado</div>
            <div className="legend-item"><div className="legend-swatch" style={{ background: "#a16207" }}></div>Fim de semana</div>
            <div className="legend-item"><div className="legend-swatch" style={{ background: "#0f172a", border: "1px dashed #475569" }}></div>Fora do período</div>
          </div>
        </div>

        <div className="panel">
          <h2>🎉 Feriados {periodo.ano}</h2>
          <div className="holidays-list">
            {feriadosAno.map((f) => {
              const d = parseISO(f.data);
              const passou = d < hoje && !isSameDay(d, hoje);
              const dowCurto = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"][d.getDay()];
              return (
                <div key={f.data} className={`holiday-item ${passou ? "past" : ""}`}>
                  <div className="date">
                    {d.toLocaleDateString("pt-BR")}
                    {f.tipo === "facultativo" && <span style={{ marginLeft: 6, color: "#64748b" }}>(facultativo)</span>}
                  </div>
                  <div className="name">{f.nome}</div>
                  <div className="dow">{(dowCurto === "Dom" || dowCurto === "Sáb")
                    ? dowCurto + " — cai no fim de semana"
                    : dowCurto}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function TabelaSemanas({ semanas, feriadosMap, minutosPorDia, hoje, periodo, diaSelecionado, onSelectDay }) {
  return (
    <div className="week-grid">
      <div className="week-head">
        {DIAS_SEMANA_CURTO.map((d) => (
          <div key={d} className="week-head-cell">{d}</div>
        ))}
        <div className="week-head-cell totals">Esperado</div>
        <div className="week-head-cell totals">Trabalhado</div>
        <div className="week-head-cell totals">Diferença</div>
      </div>

      {semanas.map((semana, idx) => (
        <div key={idx} className="week-row">
          {semana.dias.map(({ data, iso, dentro }) => {
            const dow = data.getDay();
            const ehFds = dow === 0 || dow === 6;
            const feriado = feriadosMap[iso];
            const ehFeriado = feriado && feriado.tipo !== "facultativo";
            const minutos = dentro ? minutosEfetivos(iso, data, feriadosMap, minutosPorDia) : 0;
            const editado = iso in minutosPorDia;
            const ehHoje = isSameDay(data, hoje);
            const selecionado = diaSelecionado === iso;

            let cls = "day-cell";
            if (!dentro) cls += " fora";
            if (ehFds) cls += " weekend";
            if (ehFeriado) cls += " holiday";
            if (dentro && minutos > 0) {
              cls += minutos >= MIN_POR_DIA ? " worked" : " partial";
            }
            if (ehHoje) cls += " today";
            if (selecionado) cls += " selected";

            return (
              <div key={iso} className={cls} onClick={() => dentro && onSelectDay(iso)}>
                <div className="day-num">{data.getDate()}/{data.getMonth() + 1}{editado && dentro ? " ✎" : ""}</div>
                {ehFeriado && <div className="holiday-name">{feriado.nome}</div>}
                {dentro && minutos > 0 && (
                  <div className="day-hours">{fmtHM(minutos)}</div>
                )}
              </div>
            );
          })}
          <div className="week-total-cell">{fmtHM(semana.esperado)}</div>
          <div className="week-total-cell">{fmtHM(semana.trabalhado)}</div>
          <div className={`week-total-cell ${semana.saldo >= 0 ? "ok" : "neg"}`}>
            {semana.saldo >= 0 ? "+" : ""}{fmtHM(semana.saldo)}
          </div>
        </div>
      ))}
    </div>
  );
}

function TotalizadorMes({ total }) {
  return (
    <div className="total-row">
      <div className="total-label">TOTAL DO MÊS</div>
      <div className="total-item">
        <span>Esperado:</span> <strong>{fmtHM(total.esperado)}</strong>
      </div>
      <div className="total-item">
        <span>Trabalhado:</span> <strong>{fmtHM(total.trabalhado)}</strong>
      </div>
      <div className={`total-item ${total.saldo >= 0 ? "ok" : "neg"}`}>
        <span>Diferença:</span> <strong>{total.saldo >= 0 ? "+" : ""}{fmtHM(total.saldo)}</strong>
      </div>
    </div>
  );
}

function DiaDetalhe({ iso, feriadosMap, minutosPorDia, onRegistrar }) {
  const data = parseISO(iso);
  const dow = data.getDay();
  const feriado = feriadosMap[iso];
  const ehFds = dow === 0 || dow === 6;
  const editado = iso in minutosPorDia;
  const minutosExib = minutosEfetivos(iso, data, feriadosMap, minutosPorDia);
  const [input, setInput] = useState(fmtHMinput(minutosExib));
  const [erro, setErro] = useState("");

  useEffect(() => {
    setInput(fmtHMinput(minutosExib));
    setErro("");
  }, [iso, minutosExib]);

  let tipo = "workday";
  let tipoLabel = "Dia útil";
  if (feriado && feriado.tipo !== "facultativo") {
    tipo = "holiday"; tipoLabel = "Feriado nacional";
  } else if (ehFds) {
    tipo = "weekend"; tipoLabel = "Fim de semana";
  }

  const salvar = () => {
    if (input.trim() === "") {
      onRegistrar(iso, null);
      setErro("");
      return;
    }
    const m = parseTempo(input);
    if (m == null) {
      setErro('Formato inválido. Use 8:30, 8h30 ou 8');
      return;
    }
    setErro("");
    onRegistrar(iso, m);
  };

  return (
    <div className="detail-panel">
      <h3>
        {data.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        <span className={`badge ${tipo}`} style={{ marginLeft: 10 }}>{tipoLabel}</span>
      </h3>
      {feriado && <p><strong>{feriado.nome}</strong>{feriado.tipo === "facultativo" && " (ponto facultativo)"}</p>}
      <p>
        {feriado && feriado.tipo !== "facultativo"
          ? "Feriado nacional — não precisa trabalhar."
          : ehFds
            ? "Sábado/Domingo — normalmente não se trabalha, mas pode registrar horas se trabalhou."
            : `Esperado: 8h00`}
      </p>
      <div className="input-row">
        <label>Horas (ex: 8:30):</label>
        <input
          type="text"
          placeholder="8:30"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onBlur={salvar}
          onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
        />
        {editado && (
          <button onClick={() => onRegistrar(iso, null)}>Voltar ao padrão</button>
        )}
        {erro && <span style={{ color: "#f87171", fontSize: "0.8rem" }}>{erro}</span>}
      </div>
      <p style={{ marginTop: 8, fontSize: "0.75rem", color: "#64748b" }}>
        Formatos aceitos: <code>8:30</code>, <code>8h30</code>, <code>8h</code>, <code>8</code>
        {editado && <span style={{ marginLeft: 8, color: "#a78bfa" }}>· valor ajustado manualmente</span>}
      </p>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
