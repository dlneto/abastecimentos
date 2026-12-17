/**
 * Receptor dos abastecimentos da página do GitHub Pages.
 *
 * Grava na planilha "Controle de abastecimento", aba "Respostas ao formulário 1",
 * nas mesmas colunas A:K do formulário do Google, e acrescenta:
 *   L Data/hora do abastecimento | M Tanque cheio | N Observações
 *   O Preço por litro            | P ID do registro | Q Alertas
 *   R Posto do período apurado   | S Combustível do período
 *   T Km do período              | U Litros consumidos no período
 *   V Consumo do período (km/l)  | W Custo por km (R$/km)
 *   X Apuração válida para qualidade do posto | Y Custo do período (R$)
 *
 * Apuração do período: o combustível consumido entre o abastecimento
 * anterior e este foi fornecido pelo posto ANTERIOR. Então consumo e
 * custo/km fechados neste registro são atribuídos ao posto anterior:
 *   consumo  = km do período / litros colocados agora (tanque cheio)
 *   custo/km = preço por litro pago no posto anterior / consumo
 * Só é apuração válida para comparar qualidade de posto quando os dois
 * abastecimentos completaram o tanque e não houve divergência de km
 * confirmada (combustível misturado de abastecimento não registrado).
 * A aba "Qualidade por posto" resume consumo e custo/km médios
 * ponderados por veículo, posto e combustível, só com apurações válidas.
 *
 * Robustez:
 * - LockService: dois envios simultâneos não se atropelam.
 * - ID do registro: reenvio do mesmo registro não duplica a linha.
 * - Validação de veículo/combustível/posto e faixas numéricas.
 * - Km total menor ou igual ao do abastecimento anterior é recusado.
 * - Km parcial divergente da diferença dos km totais (tolerância de
 *   2 km) só entra com a confirmação explícita da página, e fica
 *   sinalizado na coluna Q. Salto grande de km também é sinalizado.
 *
 * Publicação: Implantar > Novo app da Web > executar como o proprietário,
 * acesso "Qualquer pessoa". A URL /exec vai em ENDPOINT_URL no index.html.
 */

var SPREADSHEET_ID = '1kGHlBs3KkDBBtzFfMVPhey3sLs5dEwzzycGkzL74a6Y';
var SHEET_NAME = 'Respostas ao formulário 1';
var VEICULOS = ['HB20', 'T-Cross', 'Maxsym', 'Stepway'];
var COMBUSTIVEIS = ['Alcool', 'Gasolina', 'Aditivada'];
var POSTOS = ['Dada', 'Heitor', 'CF', 'Outro'];
var EXTRA_HEADERS = ['Data/hora do abastecimento', 'Tanque cheio', 'Observações',
                     'Preço por litro', 'ID do registro', 'Alertas',
                     'Posto do período apurado', 'Combustível do período',
                     'Km do período', 'Litros consumidos no período',
                     'Consumo do período (km/l)', 'Custo por km (R$/km)',
                     'Apuração válida', 'Custo do período (R$)'];

function sheet_() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('Aba não encontrada: ' + SHEET_NAME);
  return sh;
}

/** Garante os cabeçalhos L:Q sem tocar nas colunas A:K do formulário. */
function ensureHeaders_(sh) {
  var current = sh.getRange(1, 12, 1, EXTRA_HEADERS.length).getValues()[0];
  var missing = EXTRA_HEADERS.some(function (h, i) { return current[i] !== h; });
  if (missing) sh.getRange(1, 12, 1, EXTRA_HEADERS.length).setValues([EXTRA_HEADERS]);
}

/** Aba de resumo da qualidade por posto (criada uma vez, se não existir). */
function ensureSummary_() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  if (ss.getSheetByName('Qualidade por posto')) return;
  var sh = ss.insertSheet('Qualidade por posto');
  sh.getRange(1, 1, 1, 9).setValues([['Veículo', 'Posto do período apurado',
    'Combustível do período', 'Períodos apurados', 'Km apurados',
    'Litros consumidos', 'Custo do combustível consumido (R$)',
    'Consumo médio (km/l)', 'Custo médio (R$/km)']]);
  sh.getRange(2, 1).setFormula(
    "=IFERROR(QUERY('" + SHEET_NAME + "'!C:Y;" +
    "\"select C,R,S,count(T),sum(T),sum(U),sum(Y) where X='Sim' and R is not null " +
    "group by C,R,S order by C,R,S label count(T)'',sum(T)'',sum(U)'',sum(Y)''\";0);\"\")");
  sh.getRange(2, 8).setFormula('=ARRAYFORMULA(IF(E2:E="";"";E2:E/F2:F))');
  sh.getRange(2, 9).setFormula('=ARRAYFORMULA(IF(E2:E="";"";G2:G/E2:E))');
}

/** Rode uma vez no editor para preparar os cabeçalhos e autorizar o script. */
function setup() {
  ensureHeaders_(sheet_());
  ensureSummary_();
}

function num_(v) {
  if (v === null || v === undefined || v === '') return null;
  var n = Number(String(v).replace(',', '.'));
  return isFinite(n) ? n : null;
}

function validate_(d) {
  if (!d || typeof d !== 'object') return 'Dados inválidos.';
  if (VEICULOS.indexOf(d.veiculo) < 0) return 'Veículo inválido.';
  if (COMBUSTIVEIS.indexOf(d.combustivel) < 0) return 'Combustível inválido.';
  if (POSTOS.indexOf(d.posto) < 0) return 'Posto inválido.';
  var kmTotal = num_(d.kmTotal), kmParcial = num_(d.kmParcial);
  var valor = num_(d.valor), litros = num_(d.litros), painel = num_(d.consumoPainel);
  if (!(kmTotal > 0) || kmTotal > 2000000) return 'Km total inválido.';
  if (!(kmParcial > 0) || kmParcial > 3000) return 'Km parcial inválido.';
  if (painel !== null && (painel <= 0 || painel > 60)) return 'Consumo do painel inválido.';
  if (!(valor > 0) || valor > 5000) return 'Valor inválido.';
  if (!(litros > 0) || litros > 300) return 'Litros inválidos.';
  var preco = valor / litros;
  if (preco < 1 || preco > 20) return 'Preço por litro fora do esperado.';
  if (d.posto === 'Outro' && !String(d.identificacaoPosto || '').trim())
    return 'Posto "Outro" exige a identificação do posto.';
  if (!d.id || String(d.id).length > 80) return 'ID do registro inválido.';
  return '';
}

var TOLERANCIA_KM = 2;
var CAPACIDADE = { 'HB20': 50, 'T-Cross': 52, 'Stepway': 50, 'Maxsym': 13 };

/** Último abastecimento do veículo: {kmTotal, data} ou null. */
function lastRecord_(sh, veiculo) {
  var last = sh.getLastRow();
  if (last < 2) return null;
  var values = sh.getRange(2, 1, last - 1, 15).getValues(); // A:O
  for (var i = values.length - 1; i >= 0; i--) {
    if (values[i][2] === veiculo) {
      var km = num_(values[i][4]);
      if (km) {
        var when = values[i][0];
        var valorAnt = num_(values[i][8]), litrosAnt = num_(values[i][9]);
        var precoAnt = num_(values[i][14]);
        if (!precoAnt && valorAnt && litrosAnt) precoAnt = valorAnt / litrosAnt;
        var postoAnt = String(values[i][7] || '');
        var identAnt = String(values[i][10] || '').trim();
        return {
          kmTotal: km,
          timestamp: (when instanceof Date) ? when.getTime() : 0,
          data: (when instanceof Date)
            ? Utilities.formatDate(when, 'America/Sao_Paulo', 'dd/MM/yyyy')
            : String(when || '').slice(0, 10),
          posto: (postoAnt === 'Outro' && identAnt) ? identAnt : postoAnt,
          combustivel: String(values[i][3] || ''),
          precoLitro: precoAnt,
          tanqueCheio: String(values[i][12] || '')
        };
      }
    }
  }
  return null;
}

/** Normaliza um posto do histórico para a opção oferecida na página.
 * Postos fixos (Dada/Heitor/CF) continuam eles mesmos; qualquer outro
 * nome (posto "Outro" com identificação, ou nome livre do formulário
 * antigo, ex.: "Serra azul") vira posto "Outro" com a identificação
 * preenchida, que é o que o receptor aceita gravar. "Outro" sem
 * identificação não identifica posto nenhum e é ignorado (a opção
 * genérica "Outro" da página já cobre esse caso). */
function stationOption_(posto, ident) {
  posto = String(posto || '').trim();
  ident = String(ident || '').trim();
  for (var i = 0; i < POSTOS.length - 1; i++) { // sem o "Outro"
    if (posto.toLowerCase() === POSTOS[i].toLowerCase())
      return { rotulo: POSTOS[i], posto: POSTOS[i], identificacao: '' };
  }
  var rotulo = (posto.toLowerCase() === 'outro') ? ident : (ident || posto);
  if (!rotulo || rotulo.toLowerCase() === 'outro') return null;
  return { rotulo: rotulo, posto: 'Outro', identificacao: rotulo };
}

/** Até 3 postos distintos mais recentes do veículo, do mais recente
 * para o mais antigo. A página mostra só esses (último primeiro) mais
 * a opção genérica "Outro". */
function recentStations_(sh, veiculo) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(2, 1, last - 1, 11).getValues(); // A:K
  var seen = {}, out = [];
  for (var i = values.length - 1; i >= 0 && out.length < 3; i--) {
    if (values[i][2] !== veiculo) continue;
    var opt = stationOption_(values[i][7], values[i][10]);
    if (!opt) continue;
    var key = opt.rotulo.toLowerCase();
    if (seen[key]) continue;
    seen[key] = true;
    out.push(opt);
  }
  return out;
}

/**
 * Matriz pessoa x veículo da aba "Quem abastece" (Nome | T-CROSS | Maxym |
 * HB | Stepway, com TRUE/FALSE). Devolve {nome: [veículos permitidos]}.
 * A planilha manda: editar a aba muda o alerta sem republicar a página.
 */
function quemAbastece_() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sh = ss.getSheetByName('Quem abastece');
  if (!sh) return {};
  var values = sh.getDataRange().getValues();
  if (values.length < 2) return {};
  var aliases = { 'T-CROSS': 'T-Cross', 'T-Cross': 'T-Cross', 'Maxym': 'Maxsym',
                  'Maxsym': 'Maxsym', 'HB': 'HB20', 'HB20': 'HB20',
                  'Stepway': 'Stepway' };
  var header = values[0].map(function (h) { return aliases[String(h).trim()] || ''; });
  var matriz = {};
  for (var i = 1; i < values.length; i++) {
    var nome = String(values[i][0] || '').trim();
    if (!nome) continue;
    var permitidos = [];
    for (var j = 1; j < header.length; j++) {
      var v = values[i][j];
      if (header[j] && (v === true || String(v).toUpperCase() === 'TRUE' || v === 1))
        permitidos.push(header[j]);
    }
    matriz[nome] = permitidos;
  }
  return matriz;
}

function findById_(sh, id) {
  var last = sh.getLastRow();
  if (last < 2 || !id) return 0;
  var ids = sh.getRange(2, 16, last - 1, 1).getValues(); // coluna P
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return i + 2;
  }
  return 0;
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var d = JSON.parse(e.postData.contents);
    var problem = validate_(d);
    if (problem) return json_({ ok: false, error: problem });

    var sh = sheet_();
    ensureHeaders_(sh);
    ensureSummary_();

    var existing = findById_(sh, d.id);
    if (existing) return json_({ ok: true, duplicate: true, row: existing });

    var kmTotal = num_(d.kmTotal), kmParcial = num_(d.kmParcial);
    var valor = num_(d.valor), litros = num_(d.litros);
    var alerts = [];
    var prev = lastRecord_(sh, d.veiculo);
    if (prev) {
      if (kmTotal <= prev.kmTotal) {
        return json_({ ok: false, error: 'Km total (' + kmTotal +
          ') precisa ser maior que o do abastecimento anterior (' +
          prev.kmTotal + ' km em ' + prev.data + ').' });
      }
      var esperado = kmTotal - prev.kmTotal;
      if (Math.abs(kmParcial - esperado) > TOLERANCIA_KM) {
        if (!d.confirmacaoKm) {
          return json_({ ok: false, error: 'Km parcial (' + kmParcial +
            ') não bate com a diferença para o abastecimento anterior (' +
            esperado + ' km).' });
        }
        alerts.push('Km parcial divergente confirmado: parcial ' + kmParcial +
          ', diferença ' + esperado);
      }
      if (esperado > 1500) alerts.push('Salto de km grande desde o último (' + prev.kmTotal + ')');
    }

    /* Duplicidade exata: mesmo veículo e mesmo km total já gravados */
    var lastRow = sh.getLastRow();
    if (lastRow >= 2) {
      var rows = sh.getRange(2, 3, lastRow - 1, 3).getValues(); // C:E
      for (var i = 0; i < rows.length; i++) {
        if (rows[i][0] === d.veiculo && num_(rows[i][2]) === kmTotal) {
          return json_({ ok: false, error: 'Já existe abastecimento do ' +
            d.veiculo + ' com ' + kmTotal + ' km. Registro duplicado recusado.' });
        }
      }
    }

    var when = d.dataHora ? new Date(d.dataHora) : new Date();
    if (isNaN(when.getTime()) || when.getTime() > Date.now() + 86400000) when = new Date();

    /* Avisos que pedem confirmação explícita da página */
    var warnings = [];
    var consumo = kmParcial / litros;
    if (d.veiculo === 'Maxsym' && (consumo < 15 || consumo > 40))
      warnings.push('Consumo calculado fora da faixa da Maxsym: ' + consumo.toFixed(1) + ' km/l');
    if (d.veiculo !== 'Maxsym' && (consumo < 4 || consumo > 20))
      warnings.push('Consumo calculado fora da faixa de carro: ' + consumo.toFixed(1) + ' km/l');
    var painel = num_(d.consumoPainel);
    if (painel && Math.abs(painel - consumo) / consumo > 0.30)
      warnings.push('Consumo do painel diverge mais de 30% do calculado');
    if (CAPACIDADE[d.veiculo] && litros > CAPACIDADE[d.veiculo])
      warnings.push('Litros acima da capacidade aproximada do tanque (' + CAPACIDADE[d.veiculo] + ' l)');
    if (d.veiculo === 'Maxsym' && d.combustivel === 'Alcool')
      warnings.push('Maxsym com álcool');
    if (prev && prev.timestamp) {
      if (when.getTime() < prev.timestamp - 86400000)
        warnings.push('Data anterior à do último registro (' + prev.data + ')');
      var dias = Math.max((when.getTime() - prev.timestamp) / 86400000, 1);
      if ((kmTotal - prev.kmTotal) / dias > 1500)
        warnings.push('Salto de km muito alto para o período');
    }
    if (warnings.length && !d.confirmacaoExtra) {
      return json_({ ok: false, error: 'Confirmação necessária: ' + warnings.join('; ') });
    }
    alerts = alerts.concat(warnings);

    /* Quem abastece: alerta se a pessoa não estiver cadastrada para o veículo */
    var quem = String(d.quem || '').trim();
    if (quem) {
      var matriz = {};
      try { matriz = quemAbastece_(); } catch (err) { matriz = {}; }
      if (Object.keys(matriz).length) {
        if (!matriz.hasOwnProperty(quem)) {
          if (!d.confirmacaoQuem) {
            return json_({ ok: false, error: 'Atenção: ' + quem +
              ' não está na lista de quem abastece da planilha. Confirme para registrar assim mesmo.' });
          }
          alerts.push('Quem abasteceu fora da lista confirmada: ' + quem);
        } else if (matriz[quem].indexOf(d.veiculo) < 0) {
          if (!d.confirmacaoQuem) {
            return json_({ ok: false, error: 'Atenção: ' + quem +
              ' não está cadastrado(a) para abastecer o ' + d.veiculo +
              ' (veículos: ' + (matriz[quem].join(', ') || 'nenhum') +
              '). Confirme para registrar assim mesmo.' });
          }
          alerts.push('Quem abasteceu não cadastrado para o veículo, confirmado: ' +
            quem + ' / ' + d.veiculo);
        }
      }
    }

    /* Fecha o período: consumo e custo/km do combustível do posto anterior */
    var apuracao = { posto:'', combustivel:'', km:'', litros:'', consumo:'',
                     custoKm:'', valida:'', custoPeriodo:'' };
    if (prev) {
      var kmPeriodo = kmTotal - prev.kmTotal;
      apuracao.posto = prev.posto;
      apuracao.combustivel = prev.combustivel;
      apuracao.km = kmPeriodo;
      var divergiu = Math.abs(kmParcial - kmPeriodo) > TOLERANCIA_KM;
      if (d.tanqueCheio === 'Não' || prev.tanqueCheio === 'Não') {
        apuracao.valida = 'Não';
        alerts.push('Período não apurado para qualidade do posto: tanque não completado');
      } else {
        apuracao.litros = litros;
        apuracao.consumo = Math.round((kmPeriodo / litros) * 100) / 100;
        if (prev.precoLitro) {
          apuracao.custoPeriodo = Math.round(litros * prev.precoLitro * 100) / 100;
          apuracao.custoKm = Math.round((apuracao.custoPeriodo / kmPeriodo) * 10000) / 10000;
        }
        if (divergiu) {
          apuracao.valida = 'Não';
          alerts.push('Período com combustível misturado (divergência de km confirmada): fora da comparação de postos');
        } else if (!prev.tanqueCheio) {
          apuracao.valida = 'Ressalva';
          alerts.push('Apuração com ressalva: tanque cheio do abastecimento anterior não confirmado');
        } else {
          apuracao.valida = 'Sim';
        }
      }
    }

    sh.appendRow([
      new Date(),                                   // A carimbo do registro
      quem,                                        // B quem abasteceu (nome)
      d.veiculo,                                    // C
      d.combustivel,                                // D
      kmTotal,                                      // E
      num_(d.kmParcial),                            // F
      num_(d.consumoPainel),                        // G (pode ser vazio)
      d.posto,                                      // H
      valor,                                        // I
      litros,                                       // J
      String(d.identificacaoPosto || '').slice(0, 80), // K
      when,                                         // L data/hora do abastecimento
      d.tanqueCheio === 'Não' ? 'Não' : 'Sim',      // M
      ((quem ? 'Quem abasteceu: ' + quem : '') +
        (quem && d.observacoes ? ' — ' : '') +
        String(d.observacoes || '')).slice(0, 200), // N
      Math.round((valor / litros) * 1000) / 1000,   // O preço por litro
      String(d.id),                                 // P
      alerts.join('; '),                            // Q
      apuracao.posto,                               // R posto do período
      apuracao.combustivel,                         // S
      apuracao.km,                                  // T
      apuracao.litros,                              // U
      apuracao.consumo,                             // V km/l do período
      apuracao.custoKm,                             // W R$/km do período
      apuracao.valida,                              // X
      apuracao.custoPeriodo                         // Y
    ]);
    return json_({ ok: true, row: sh.getLastRow(), alerts: alerts });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/** Consulta de confirmação usada pela página: ?id=...&callback=... */
function doGet(e) {
  var params = (e && e.parameter) || {};
  var callback = params.callback || '';
  var result;
  if (params.quem) {
    /* Matriz pessoa x veículo da aba "Quem abastece", para o alerta da página */
    var matriz = {};
    try { matriz = quemAbastece_(); } catch (err) { matriz = {}; }
    result = { ok: true, quem: matriz };
  } else if (params.ultimo) {
    /* Último abastecimento do veículo, para a página validar os km */
    var rec = null, recentes = [];
    try {
      var shUlt = sheet_();
      rec = lastRecord_(shUlt, params.ultimo);
      recentes = recentStations_(shUlt, params.ultimo);
    } catch (err) { rec = null; recentes = []; }
    result = rec
      ? { ok: true, found: true, veiculo: params.ultimo, kmTotal: rec.kmTotal,
          data: rec.data, posto: rec.posto, combustivel: rec.combustivel,
          precoLitro: rec.precoLitro, tanqueCheio: rec.tanqueCheio,
          postosRecentes: recentes }
      : { ok: true, found: false, veiculo: params.ultimo,
          postosRecentes: recentes };
  } else {
    var row = 0;
    try { row = findById_(sheet_(), params.id); } catch (err) { row = 0; }
    result = { ok: true, found: row > 0, row: row };
  }
  var payload = JSON.stringify(result);
  if (callback && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + payload + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(payload)
    .setMimeType(ContentService.MimeType.JSON);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
