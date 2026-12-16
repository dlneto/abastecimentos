# Abastecimentos

Página de cadastro de abastecimentos, no mesmo padrão do sistema da Ceia:
site estático no GitHub Pages gravando na planilha **Controle de abastecimento**.

- Página: `index.html` (repositório `dlneto/abastecimentos` → https://dlneto.github.io/abastecimentos/)
- Receptor: `Code.gs`, um Apps Script Web App que acrescenta a linha na aba
  “Respostas ao formulário 1”, nas colunas A:K de sempre, mais L:Q
  (data/hora do abastecimento, tanque cheio, observações, preço por litro,
  ID do registro e alertas de conferência).
- Sem senha: quem tiver o link cadastra. O receptor valida veículo
  (HB20, T-Cross, Maxsym, Stepway), combustível, posto e faixas numéricas
  e evita duplicidade pelo ID do registro.
- Validação de km (página e receptor): o km total precisa ser maior que
  o do abastecimento anterior do mesmo veículo — a página mostra esse
  último registro ao escolher o veículo. O km parcial precisa bater com
  a diferença dos km totais (tolerância de 2 km); divergindo, só salva
  com a confirmação explícita na página (abastecimento anterior não
  registrado / parcial zerado em outro momento) e fica sinalizado na
  coluna Q.
- Quem abastece: a página pede quem abasteceu, com a lista da aba
  “Quem abastece” da planilha (Nome × veículo, TRUE/FALSE), lida pelo
  receptor a cada abertura — editar a aba muda o alerta sem republicar.
  Se a pessoa não estiver cadastrada para o veículo escolhido, a página
  alerta na hora do preenchimento e só salva com confirmação explícita;
  o receptor confere de novo e sinaliza na coluna Q. O nome vai para as
  observações da linha (“Quem abasteceu: …”).
- Virtus e Argo saíram da lista; o histórico deles continua na planilha.
- O formulário do Google e as abas por veículo não são alterados; os
  alertas de revisão (HB20 19.000 km, T-Cross 9.000 km) seguem lendo a
  mesma planilha.

## Publicação

1. Criar o Apps Script a partir da planilha (Extensões → Apps Script),
   colar `Code.gs`, rodar `setup()` uma vez e autorizar.
2. Implantar como app da Web: executar como o proprietário, acesso
   “Qualquer pessoa”. Copiar a URL `/exec`.
3. Colar a URL em `ENDPOINT_URL` no `index.html` (vazia = modo prévia,
   que não grava).
4. Publicar `index.html` no GitHub Pages e testar com um registro real
   no celular, conferindo a linha nova na planilha.

## Consumo e custo por km por posto

O combustível consumido entre um abastecimento e o seguinte foi fornecido
pelo posto anterior. Ao registrar, o receptor fecha o período e grava nas
colunas R:Y o posto e o combustível do período (os do abastecimento
anterior), km do período, litros consumidos (os colocados agora, com tanque
cheio), consumo do período (km/l), custo por km (preço pago no posto
anterior ÷ consumo), se a apuração é válida para comparar qualidade de
posto e o custo do período. Apuração válida exige tanque cheio nos dois
abastecimentos e nenhuma divergência de km confirmada (combustível
misturado). A aba “Qualidade por posto”, criada automaticamente, resume
consumo e custo/km médios ponderados por veículo, posto e combustível,
só com apurações válidas.

Nas abas antigas por veículo, a fórmula de Consumo já apontava nessa
direção (consumo do período seguinte na linha do posto que forneceu), mas
as fórmulas param na linha 32, não há custo por km, e a aba Maxym está
quebrada (#REF!). Nada disso é alterado pelo sistema novo.
