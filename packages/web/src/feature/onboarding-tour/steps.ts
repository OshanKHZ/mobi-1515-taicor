export type TourSide = "right" | "left" | "top" | "bottom";

export interface TourStep {
  id: string;
  selector: string;
  title: string;
  body: string;
  side: TourSide;
  route: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: "central",
    selector: "#tour-nav-central",
    title: "Central",
    body: "Aqui você pergunta por uma linha ou ponto e abre ou acompanha um caso. É o ponto de partida do dia a dia na Urca.",
    side: "right",
    route: "/central",
  },
  {
    id: "decidir",
    selector: "#tour-nav-decidir",
    title: "Para decidir",
    body: "Fila dos avisos prontos para você aprovar ou rejeitar. Os casos mais graves aparecem primeiro.",
    side: "right",
    route: "/decidir",
  },
  {
    id: "agents",
    selector: "#tour-agents",
    title: "Agentes",
    body: "Vigia detecta intervalos anormais, Investigador reúne provas, Revisor escreve o aviso e o Supervisor decide o que chega até você.",
    side: "right",
    route: "/central",
  },
  {
    id: "casos",
    selector: "#tour-nav-casos",
    title: "Casos",
    body: "Lista completa dos casos em investigação. Abra um caso para ver evidências, rascunho do aviso e o passo a passo dos agentes.",
    side: "right",
    route: "/casos",
  },
  {
    id: "mapa",
    selector: "#tour-nav-mapa",
    title: "Mapa",
    body: "Acompanhe ônibus e pontos no mapa, com replay de GPS quando precisar entender o que aconteceu na linha.",
    side: "right",
    route: "/mapa",
  },
  {
    id: "qrcodes",
    selector: "#tour-nav-qrcodes",
    title: "QR Codes",
    body: "Gere e gerencie os QR Codes dos pontos. O passageiro escaneia e vê avisos e a consulta do ponto.",
    side: "right",
    route: "/qrcodes",
  },
  {
    id: "pedidos",
    selector: "#tour-nav-pedidos",
    title: "Pedidos dos passageiros",
    body: "Perguntas e pedidos feitos no chat do ponto aparecem aqui para a equipe acompanhar.",
    side: "right",
    route: "/pedidos",
  },
  {
    id: "ponto",
    selector: "#tour-nav-ponto",
    title: "Consulta do passageiro",
    body: "Visão pública do ponto: avisos publicados e o chat “Pergunte à Urca”. Não precisa de login.",
    side: "right",
    route: "/central",
  },
  {
    id: "user",
    selector: "#tour-user",
    title: "Sua conta",
    body: "Menu com seu nome e papel. Dali você abre Meu perfil, Equipe e sai da Central. Em Configurações ficam os limiares operacionais.",
    side: "right",
    route: "/central",
  },
];
