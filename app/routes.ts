import {
  type RouteConfig,
  index,
  layout,
  route,
} from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("onboarding", "routes/onboarding.tsx"),
  route("carreira/new", "routes/carreira.new.tsx"),
  layout("routes/carreira.layout.tsx", [
    route("carreira/:saveId", "routes/carreira.$saveId.tsx"),
    route("carreira/:saveId/elenco", "routes/carreira.$saveId.elenco.tsx"),
    route(
      "carreira/:saveId/elenco/formacao",
      "routes/carreira.$saveId.elenco.formacao.tsx",
    ),
    route(
      "carreira/:saveId/elenco/jogadores",
      "routes/carreira.$saveId.elenco.jogadores.tsx",
    ),
    route("carreira/:saveId/base", "routes/carreira.$saveId.base.tsx"),
    route(
      "carreira/:saveId/jogador/:playerId",
      "routes/carreira.$saveId.jogador.$playerId.tsx",
    ),
    route(
      "carreira/:saveId/transferencias",
      "routes/carreira.$saveId.transferencias.tsx",
    ),
    route(
      "carreira/:saveId/transferencias/mercado",
      "routes/carreira.$saveId.transferencias.mercado.tsx",
    ),
    route(
      "carreira/:saveId/transferencias/vender",
      "routes/carreira.$saveId.transferencias.vender.tsx",
    ),
    route(
      "carreira/:saveId/transferencias/historico",
      "routes/carreira.$saveId.transferencias.historico.tsx",
    ),
    route(
      "carreira/:saveId/escritorio",
      "routes/carreira.$saveId.escritorio.tsx",
    ),
    route(
      "carreira/:saveId/escritorio/financas",
      "routes/carreira.$saveId.escritorio.financas.tsx",
    ),
    route(
      "carreira/:saveId/escritorio/notificacoes",
      "routes/carreira.$saveId.escritorio.notificacoes.tsx",
    ),
    route(
      "carreira/:saveId/escritorio/notificacoes/:notificationId",
      "routes/carreira.$saveId.escritorio.notificacoes.$notificationId.tsx",
    ),
    route(
      "carreira/:saveId/escritorio/patrocinios",
      "routes/carreira.$saveId.escritorio.patrocinios.tsx",
    ),
    route(
      "carreira/:saveId/escritorio/estadio",
      "routes/carreira.$saveId.escritorio.estadio.tsx",
    ),
    route(
      "carreira/:saveId/escritorio/olheiros",
      "routes/carreira.$saveId.escritorio.olheiros.tsx",
    ),
    route(
      "carreira/:saveId/temporada",
      "routes/carreira.$saveId.temporada.tsx",
    ),
    route("carreira/:saveId/tabela", "routes/carreira.$saveId.tabela.tsx"),
    route("carreira/:saveId/status", "routes/carreira.$saveId.status.tsx"),
    route("carreira/:saveId/copa", "routes/carreira.$saveId.copa.tsx"),
    route(
      "carreira/:saveId/libertadores",
      "routes/carreira.$saveId.libertadores.tsx",
    ),
    route(
      "carreira/:saveId/calendario",
      "routes/carreira.$saveId.calendario.tsx",
    ),
  ]),
  route(
    "carreira/:saveId/partida/:matchId",
    "routes/carreira.$saveId.partida.$matchId.tsx",
  ),
] satisfies RouteConfig;
