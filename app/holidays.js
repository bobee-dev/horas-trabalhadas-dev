// Calcula a data da Páscoa (algoritmo de Meeus/Jones/Butcher)
function calcularPascoa(ano) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const L = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * L) / 451);
  const mes = Math.floor((h + L - 7 * m + 114) / 31);
  const dia = ((h + L - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

function addDias(data, dias) {
  const d = new Date(data);
  d.setDate(d.getDate() + dias);
  return d;
}

function fmtISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

// Retorna feriados nacionais do Brasil para um determinado ano
function getFeriadosNacionais(ano) {
  const pascoa = calcularPascoa(ano);
  const feriados = [
    { data: `${ano}-01-01`, nome: "Confraternização Universal", tipo: "fixo" },
    { data: fmtISO(addDias(pascoa, -48)), nome: "Carnaval (segunda)", tipo: "movel" },
    { data: fmtISO(addDias(pascoa, -47)), nome: "Carnaval (terça)", tipo: "movel" },
    { data: fmtISO(addDias(pascoa, -2)), nome: "Sexta-feira Santa", tipo: "movel" },
    { data: fmtISO(pascoa), nome: "Páscoa", tipo: "movel" },
    { data: `${ano}-04-21`, nome: "Tiradentes", tipo: "fixo" },
    { data: `${ano}-05-01`, nome: "Dia do Trabalho", tipo: "fixo" },
    { data: fmtISO(addDias(pascoa, 60)), nome: "Corpus Christi", tipo: "facultativo" },
    { data: `${ano}-09-07`, nome: "Independência do Brasil", tipo: "fixo" },
    { data: `${ano}-10-12`, nome: "Nossa Senhora Aparecida", tipo: "fixo" },
    { data: `${ano}-11-02`, nome: "Finados", tipo: "fixo" },
    { data: `${ano}-11-15`, nome: "Proclamação da República", tipo: "fixo" },
    { data: `${ano}-11-20`, nome: "Consciência Negra", tipo: "fixo" },
    { data: `${ano}-12-25`, nome: "Natal", tipo: "fixo" },
  ];
  return feriados.sort((a, b) => a.data.localeCompare(b.data));
}

function getFeriadosMap(ano) {
  const map = {};
  getFeriadosNacionais(ano).forEach((f) => {
    map[f.data] = f;
  });
  return map;
}
