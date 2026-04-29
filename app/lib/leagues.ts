export type Formation = "4-4-2" | "4-3-3" | "5-3-2";

export interface Club {
  id: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  rating: number;
  formation: Formation;
}

export interface KickoffSlot {
  /** Day-of-week offset relative to the round's anchor Saturday: 0=Sat, 1=Sun, -1=Fri, etc. */
  dayOffset: number;
  hour: number;
  minute: number;
}

export interface League {
  id: string;
  name: string;
  country: string;
  tier: number;
  relegationSlots: number;
  /** Kickoff slots for one round of the league. */
  scheduleSlots: KickoffSlot[];
  /**
   * Prize money paid at end of season, indexed by final position - 1.
   * positionPrizes[0] = champion's prize, positionPrizes[1] = 2nd, etc.
   * Positions past the array length pay 0.
   */
  positionPrizes: number[];
  clubs: Club[];
}

const SERIE_A_SLOTS: KickoffSlot[] = [
  { dayOffset: 0, hour: 16, minute: 0 },
  { dayOffset: 0, hour: 18, minute: 30 },
  { dayOffset: 0, hour: 20, minute: 0 },
  { dayOffset: 0, hour: 21, minute: 30 },
  { dayOffset: 1, hour: 11, minute: 0 },
  { dayOffset: 1, hour: 16, minute: 0 },
  { dayOffset: 1, hour: 18, minute: 30 },
  { dayOffset: 1, hour: 19, minute: 30 },
  { dayOffset: 1, hour: 20, minute: 0 },
  { dayOffset: 1, hour: 21, minute: 30 },
];

const SERIE_B_SLOTS: KickoffSlot[] = [
  { dayOffset: -1, hour: 19, minute: 0 },
  { dayOffset: -1, hour: 19, minute: 30 },
  { dayOffset: -1, hour: 21, minute: 30 },
  { dayOffset: -1, hour: 21, minute: 45 },
  { dayOffset: 0, hour: 16, minute: 30 },
  { dayOffset: 0, hour: 17, minute: 0 },
  { dayOffset: 0, hour: 18, minute: 30 },
  { dayOffset: 0, hour: 19, minute: 0 },
  { dayOffset: 0, hour: 20, minute: 30 },
  { dayOffset: 0, hour: 21, minute: 0 },
];

const SERIE_A_PRIZES: number[] = [
  100_000_000,
  50_000_000,
  40_000_000,
  30_000_000,
  20_000_000,
  15_000_000,
  12_000_000,
  10_000_000,
  8_000_000,
  7_000_000,
  6_000_000,
  5_000_000,
  4_000_000,
  3_000_000,
  2_000_000,
  1_000_000,
];

const SERIE_B_PRIZES: number[] = [
  30_000_000,
  18_000_000,
  15_000_000,
  12_000_000,
  8_000_000,
  6_000_000,
  4_000_000,
  3_000_000,
  2_000_000,
  1_500_000,
  1_000_000,
  800_000,
  600_000,
  400_000,
  200_000,
  100_000,
];

const SERIE_C_SLOTS: KickoffSlot[] = [
  { dayOffset: 0, hour: 14, minute: 30 },
  { dayOffset: 0, hour: 15, minute: 0 },
  { dayOffset: 0, hour: 16, minute: 30 },
  { dayOffset: 0, hour: 17, minute: 0 },
  { dayOffset: 1, hour: 11, minute: 0 },
  { dayOffset: 1, hour: 14, minute: 30 },
  { dayOffset: 1, hour: 15, minute: 0 },
  { dayOffset: 1, hour: 16, minute: 0 },
  { dayOffset: 1, hour: 17, minute: 30 },
  { dayOffset: 1, hour: 19, minute: 0 },
];

const SERIE_C_PRIZES: number[] = [
  10_000_000,
  6_000_000,
  4_500_000,
  3_500_000,
  2_500_000,
  2_000_000,
  1_500_000,
  1_200_000,
  900_000,
  700_000,
  500_000,
  400_000,
  300_000,
  200_000,
  100_000,
  50_000,
];

/** Liga Profesional Argentina: Fri/Sat/Sun/Mon. */
const ARG_PRIMERA_SLOTS: KickoffSlot[] = [
  { dayOffset: -1, hour: 19, minute: 0 },
  { dayOffset: -1, hour: 21, minute: 0 },
  { dayOffset: 0, hour: 14, minute: 0 },
  { dayOffset: 0, hour: 15, minute: 30 },
  { dayOffset: 0, hour: 17, minute: 0 },
  { dayOffset: 0, hour: 18, minute: 30 },
  { dayOffset: 0, hour: 20, minute: 0 },
  { dayOffset: 0, hour: 21, minute: 30 },
  { dayOffset: 1, hour: 14, minute: 0 },
  { dayOffset: 1, hour: 15, minute: 30 },
  { dayOffset: 1, hour: 17, minute: 0 },
  { dayOffset: 1, hour: 18, minute: 30 },
  { dayOffset: 1, hour: 20, minute: 0 },
  { dayOffset: 1, hour: 21, minute: 30 },
  { dayOffset: 2, hour: 19, minute: 0 },
  { dayOffset: 2, hour: 21, minute: 0 },
];

const CHL_PRIMERA_SLOTS: KickoffSlot[] = [
  { dayOffset: -1, hour: 18, minute: 30 },
  { dayOffset: -1, hour: 20, minute: 30 },
  { dayOffset: 0, hour: 15, minute: 0 },
  { dayOffset: 0, hour: 17, minute: 30 },
  { dayOffset: 0, hour: 20, minute: 0 },
  { dayOffset: 1, hour: 12, minute: 30 },
  { dayOffset: 1, hour: 15, minute: 0 },
  { dayOffset: 1, hour: 17, minute: 30 },
];

const CHL_PRIMERA_PRIZES: number[] = [
  45_000_000,
  22_000_000,
  16_000_000,
  11_000_000,
  8_000_000,
  6_000_000,
  4_500_000,
  3_500_000,
  2_800_000,
  2_200_000,
  1_700_000,
  1_300_000,
  1_000_000,
  800_000,
  600_000,
  400_000,
];

const URU_PRIMERA_SLOTS: KickoffSlot[] = [
  { dayOffset: -1, hour: 19, minute: 0 },
  { dayOffset: -1, hour: 21, minute: 0 },
  { dayOffset: 0, hour: 16, minute: 0 },
  { dayOffset: 0, hour: 18, minute: 0 },
  { dayOffset: 0, hour: 20, minute: 0 },
  { dayOffset: 1, hour: 15, minute: 0 },
  { dayOffset: 1, hour: 17, minute: 0 },
  { dayOffset: 1, hour: 19, minute: 0 },
];

const URU_PRIMERA_PRIZES: number[] = [
  40_000_000,
  20_000_000,
  15_000_000,
  10_000_000,
  7_000_000,
  5_000_000,
  4_000_000,
  3_000_000,
  2_500_000,
  2_000_000,
  1_500_000,
  1_200_000,
  900_000,
  700_000,
  500_000,
  300_000,
];

const ARG_PRIMERA_PRIZES: number[] = [
  80_000_000,
  40_000_000,
  30_000_000,
  22_000_000,
  16_000_000,
  12_000_000,
  10_000_000,
  8_000_000,
  6_500_000,
  5_500_000,
  4_500_000,
  3_500_000,
  3_000_000,
  2_500_000,
  2_000_000,
  1_500_000,
  1_200_000,
  900_000,
  700_000,
  500_000,
  300_000,
  200_000,
];

export const LEAGUES: League[] = [
  {
    id: "br-serie-a",
    name: "Brasileirão Série A",
    country: "Brasil",
    tier: 1,
    relegationSlots: 4,
    scheduleSlots: SERIE_A_SLOTS,
    positionPrizes: SERIE_A_PRIZES,
    clubs: [
      {
        id: "flamengo",
        name: "Flamengo",
        primaryColor: "#E30613",
        secondaryColor: "#000000",
        rating: 1.0,
        formation: "4-3-3",
      },
      {
        id: "palmeiras",
        name: "Palmeiras",
        primaryColor: "#006437",
        secondaryColor: "#FFFFFF",
        rating: 1.0,
        formation: "5-3-2",
      },
      {
        id: "cruzeiro",
        name: "Cruzeiro",
        primaryColor: "#003DA5",
        secondaryColor: "#FFFFFF",
        rating: 0.8,
        formation: "4-4-2",
      },
      {
        id: "mirassol",
        name: "Mirassol",
        primaryColor: "#FFD500",
        secondaryColor: "#000000",
        rating: 0.35,
        formation: "5-3-2",
      },
      {
        id: "fluminense",
        name: "Fluminense",
        primaryColor: "#7E1B2C",
        secondaryColor: "#FFFFFF",
        rating: 0.7,
        formation: "4-3-3",
      },
      {
        id: "bahia",
        name: "Bahia",
        primaryColor: "#0033A0",
        secondaryColor: "#E30613",
        rating: 0.5,
        formation: "4-4-2",
      },
      {
        id: "botafogo",
        name: "Botafogo",
        primaryColor: "#000000",
        secondaryColor: "#FFFFFF",
        rating: 0.6,
        formation: "4-3-3",
      },
      {
        id: "sao-paulo",
        name: "São Paulo",
        primaryColor: "#CE0E2D",
        secondaryColor: "#FFFFFF",
        rating: 0.9,
        formation: "4-3-3",
      },
      {
        id: "rb-bragantino",
        name: "Red Bull Bragantino",
        primaryColor: "#E30613",
        secondaryColor: "#FFFFFF",
        rating: 0.45,
        formation: "4-3-3",
      },
      {
        id: "corinthians",
        name: "Corinthians",
        primaryColor: "#000000",
        secondaryColor: "#FFFFFF",
        rating: 0.9,
        formation: "4-4-2",
      },
      {
        id: "gremio",
        name: "Grêmio",
        primaryColor: "#0093DD",
        secondaryColor: "#000000",
        rating: 0.8,
        formation: "4-4-2",
      },
      {
        id: "vasco",
        name: "Vasco",
        primaryColor: "#000000",
        secondaryColor: "#FFFFFF",
        rating: 0.6,
        formation: "4-4-2",
      },
      {
        id: "atletico-mg",
        name: "Atlético-MG",
        primaryColor: "#000000",
        secondaryColor: "#FFFFFF",
        rating: 0.7,
        formation: "4-3-3",
      },
      {
        id: "santos",
        name: "Santos",
        primaryColor: "#FFFFFF",
        secondaryColor: "#000000",
        rating: 0.9,
        formation: "4-3-3",
      },
      {
        id: "vitoria",
        name: "Vitória",
        primaryColor: "#E30613",
        secondaryColor: "#000000",
        rating: 0.42,
        formation: "4-4-2",
      },
      {
        id: "internacional",
        name: "Internacional",
        primaryColor: "#E5050F",
        secondaryColor: "#FFFFFF",
        rating: 0.8,
        formation: "4-4-2",
      },
      {
        id: "coritiba",
        name: "Coritiba",
        primaryColor: "#005F36",
        secondaryColor: "#FFFFFF",
        rating: 0.42,
        formation: "4-4-2",
      },
      {
        id: "athletico-pr",
        name: "Athletico-PR",
        primaryColor: "#CC0000",
        secondaryColor: "#000000",
        rating: 0.6,
        formation: "4-3-3",
      },
      {
        id: "chapecoense",
        name: "Chapecoense",
        primaryColor: "#00A859",
        secondaryColor: "#FFFFFF",
        rating: 0.38,
        formation: "5-3-2",
      },
      {
        id: "remo",
        name: "Remo",
        primaryColor: "#0033A0",
        secondaryColor: "#FFFFFF",
        rating: 0.32,
        formation: "4-4-2",
      },
    ],
  },
  {
    id: "br-serie-b",
    name: "Brasileirão Série B",
    country: "Brasil",
    tier: 2,
    relegationSlots: 4,
    scheduleSlots: SERIE_B_SLOTS,
    positionPrizes: SERIE_B_PRIZES,
    clubs: [
      {
        id: "america-mg",
        name: "America-MG",
        primaryColor: "#00603F",
        secondaryColor: "#FFFFFF",
        rating: 0.5,
        formation: "4-3-3",
      },
      {
        id: "athletic-club",
        name: "Athletic Club",
        primaryColor: "#FFFFFF",
        secondaryColor: "#000000",
        rating: 0.3,
        formation: "4-4-2",
      },
      {
        id: "atletico-go",
        name: "Atlético-GO",
        primaryColor: "#E30613",
        secondaryColor: "#000000",
        rating: 0.45,
        formation: "4-4-2",
      },
      {
        id: "avai",
        name: "Avaí",
        primaryColor: "#0033A0",
        secondaryColor: "#FFFFFF",
        rating: 0.35,
        formation: "4-4-2",
      },
      {
        id: "botafogo-sp",
        name: "Botafogo-SP",
        primaryColor: "#000000",
        secondaryColor: "#FFFFFF",
        rating: 0.4,
        formation: "4-4-2",
      },
      {
        id: "ceara",
        name: "Ceará",
        primaryColor: "#000000",
        secondaryColor: "#FFFFFF",
        rating: 0.45,
        formation: "5-3-2",
      },
      {
        id: "crb",
        name: "CRB",
        primaryColor: "#E30613",
        secondaryColor: "#FFFFFF",
        rating: 0.32,
        formation: "4-4-2",
      },
      {
        id: "criciuma",
        name: "Criciúma",
        primaryColor: "#FFD500",
        secondaryColor: "#000000",
        rating: 0.36,
        formation: "4-4-2",
      },
      {
        id: "cuiaba",
        name: "Cuiabá",
        primaryColor: "#006437",
        secondaryColor: "#FFD500",
        rating: 0.4,
        formation: "5-3-2",
      },
      {
        id: "fortaleza",
        name: "Fortaleza",
        primaryColor: "#003DA5",
        secondaryColor: "#E30613",
        rating: 0.5,
        formation: "5-3-2",
      },
      {
        id: "goias",
        name: "Goiás",
        primaryColor: "#00803F",
        secondaryColor: "#FFFFFF",
        rating: 0.4,
        formation: "4-4-2",
      },
      {
        id: "juventude",
        name: "Juventude",
        primaryColor: "#00803F",
        secondaryColor: "#FFFFFF",
        rating: 0.32,
        formation: "5-3-2",
      },
      {
        id: "londrina",
        name: "Londrina",
        primaryColor: "#0033A0",
        secondaryColor: "#FFFFFF",
        rating: 0.28,
        formation: "4-4-2",
      },
      {
        id: "nautico",
        name: "Náutico",
        primaryColor: "#E30613",
        secondaryColor: "#FFFFFF",
        rating: 0.3,
        formation: "4-4-2",
      },
      {
        id: "novorizontino",
        name: "Novorizontino",
        primaryColor: "#E30613",
        secondaryColor: "#000000",
        rating: 0.36,
        formation: "4-3-3",
      },
      {
        id: "operario-pr",
        name: "Operário-PR",
        primaryColor: "#000000",
        secondaryColor: "#FFFFFF",
        rating: 0.32,
        formation: "4-4-2",
      },
      {
        id: "ponte-preta",
        name: "Ponte Preta",
        primaryColor: "#000000",
        secondaryColor: "#FFFFFF",
        rating: 0.36,
        formation: "4-4-2",
      },
      {
        id: "sao-bernardo",
        name: "São Bernardo",
        primaryColor: "#FFD500",
        secondaryColor: "#000000",
        rating: 0.28,
        formation: "4-4-2",
      },
      {
        id: "sport",
        name: "Sport",
        primaryColor: "#E30613",
        secondaryColor: "#000000",
        rating: 0.5,
        formation: "4-4-2",
      },
      {
        id: "vila-nova",
        name: "Vila Nova",
        primaryColor: "#E30613",
        secondaryColor: "#FFFFFF",
        rating: 0.32,
        formation: "4-4-2",
      },
    ],
  },
  {
    id: "br-serie-c",
    name: "Brasileirão Série C",
    country: "Brasil",
    tier: 3,
    relegationSlots: 4,
    scheduleSlots: SERIE_C_SLOTS,
    positionPrizes: SERIE_C_PRIZES,
    clubs: [
      {
        id: "amazonas",
        name: "Amazonas",
        primaryColor: "#0033A0",
        secondaryColor: "#FFFFFF",
        rating: 0.27,
        formation: "4-4-2",
      },
      {
        id: "anapolis",
        name: "Anápolis",
        primaryColor: "#E30613",
        secondaryColor: "#FFFFFF",
        rating: 0.2,
        formation: "5-3-2",
      },
      {
        id: "barra-sc",
        name: "Barra-SC",
        primaryColor: "#E30613",
        secondaryColor: "#FFFFFF",
        rating: 0.2,
        formation: "4-4-2",
      },
      {
        id: "botafogo-pb",
        name: "Botafogo-PB",
        primaryColor: "#000000",
        secondaryColor: "#FFFFFF",
        rating: 0.27,
        formation: "4-4-2",
      },
      {
        id: "brusque",
        name: "Brusque",
        primaryColor: "#FFFFFF",
        secondaryColor: "#003DA5",
        rating: 0.27,
        formation: "4-3-3",
      },
      {
        id: "caxias",
        name: "Caxias",
        primaryColor: "#7E1B2C",
        secondaryColor: "#000000",
        rating: 0.23,
        formation: "4-4-2",
      },
      {
        id: "confianca",
        name: "Confiança",
        primaryColor: "#0033A0",
        secondaryColor: "#FFFFFF",
        rating: 0.23,
        formation: "5-3-2",
      },
      {
        id: "ferroviaria",
        name: "Ferroviária",
        primaryColor: "#FFFFFF",
        secondaryColor: "#E30613",
        rating: 0.3,
        formation: "4-3-3",
      },
      {
        id: "figueirense",
        name: "Figueirense",
        primaryColor: "#000000",
        secondaryColor: "#FFFFFF",
        rating: 0.32,
        formation: "4-4-2",
      },
      {
        id: "floresta",
        name: "Floresta",
        primaryColor: "#00803F",
        secondaryColor: "#FFFFFF",
        rating: 0.2,
        formation: "5-3-2",
      },
      {
        id: "guarani",
        name: "Guarani",
        primaryColor: "#00803F",
        secondaryColor: "#FFFFFF",
        rating: 0.3,
        formation: "4-4-2",
      },
      {
        id: "inter-limeira",
        name: "Inter de Limeira",
        primaryColor: "#000000",
        secondaryColor: "#E30613",
        rating: 0.23,
        formation: "4-4-2",
      },
      {
        id: "itabaiana",
        name: "Itabaiana",
        primaryColor: "#003DA5",
        secondaryColor: "#FFFFFF",
        rating: 0.2,
        formation: "5-3-2",
      },
      {
        id: "ituano",
        name: "Ituano",
        primaryColor: "#000000",
        secondaryColor: "#E30613",
        rating: 0.3,
        formation: "4-3-3",
      },
      {
        id: "maranhao",
        name: "Maranhão",
        primaryColor: "#E30613",
        secondaryColor: "#FFFFFF",
        rating: 0.2,
        formation: "4-4-2",
      },
      {
        id: "maringa",
        name: "Maringá",
        primaryColor: "#00803F",
        secondaryColor: "#FFFFFF",
        rating: 0.23,
        formation: "4-4-2",
      },
      {
        id: "paysandu",
        name: "Paysandu",
        primaryColor: "#003DA5",
        secondaryColor: "#FFFFFF",
        rating: 0.38,
        formation: "4-3-3",
      },
      {
        id: "santa-cruz",
        name: "Santa Cruz",
        primaryColor: "#E30613",
        secondaryColor: "#000000",
        rating: 0.32,
        formation: "4-4-2",
      },
      {
        id: "volta-redonda",
        name: "Volta Redonda",
        primaryColor: "#000000",
        secondaryColor: "#FFD500",
        rating: 0.23,
        formation: "4-4-2",
      },
      {
        id: "ypiranga-rs",
        name: "Ypiranga-RS",
        primaryColor: "#E30613",
        secondaryColor: "#000000",
        rating: 0.23,
        formation: "5-3-2",
      },
    ],
  },
  {
    id: "ar-primera",
    name: "Liga Profesional Argentina",
    country: "Argentina",
    tier: 1,
    relegationSlots: 0,
    scheduleSlots: ARG_PRIMERA_SLOTS,
    positionPrizes: ARG_PRIMERA_PRIZES,
    clubs: [
      {
        id: "aldosivi",
        name: "Aldosivi",
        primaryColor: "#FFD500",
        secondaryColor: "#00603F",
        rating: 0.32,
        formation: "4-4-2",
      },
      {
        id: "argentinos-juniors",
        name: "Argentinos Juniors",
        primaryColor: "#C8102E",
        secondaryColor: "#FFFFFF",
        rating: 0.5,
        formation: "4-3-3",
      },
      {
        id: "atletico-tucuman",
        name: "Atlético Tucumán",
        primaryColor: "#003DA5",
        secondaryColor: "#FFFFFF",
        rating: 0.4,
        formation: "4-4-2",
      },
      {
        id: "banfield",
        name: "Banfield",
        primaryColor: "#00603F",
        secondaryColor: "#FFFFFF",
        rating: 0.45,
        formation: "4-4-2",
      },
      {
        id: "barracas-central",
        name: "Barracas Central",
        primaryColor: "#FFFFFF",
        secondaryColor: "#C8102E",
        rating: 0.36,
        formation: "5-3-2",
      },
      {
        id: "belgrano",
        name: "Belgrano",
        primaryColor: "#75AADB",
        secondaryColor: "#FFFFFF",
        rating: 0.5,
        formation: "4-3-3",
      },
      {
        id: "boca-juniors",
        name: "Boca Juniors",
        primaryColor: "#003366",
        secondaryColor: "#FFD500",
        rating: 1.0,
        formation: "4-3-3",
      },
      {
        id: "central-cordoba",
        name: "Central Córdoba",
        primaryColor: "#000000",
        secondaryColor: "#FFFFFF",
        rating: 0.4,
        formation: "4-4-2",
      },
      {
        id: "defensa-justicia",
        name: "Defensa y Justicia",
        primaryColor: "#FFD500",
        secondaryColor: "#00603F",
        rating: 0.5,
        formation: "4-3-3",
      },
      {
        id: "deportivo-riestra",
        name: "Deportivo Riestra",
        primaryColor: "#FFFFFF",
        secondaryColor: "#000000",
        rating: 0.36,
        formation: "5-3-2",
      },
      {
        id: "estudiantes-rio-cuarto",
        name: "Estudiantes de Río Cuarto",
        primaryColor: "#C8102E",
        secondaryColor: "#FFFFFF",
        rating: 0.32,
        formation: "4-4-2",
      },
      {
        id: "estudiantes-lp",
        name: "Estudiantes de La Plata",
        primaryColor: "#C8102E",
        secondaryColor: "#FFFFFF",
        rating: 0.7,
        formation: "4-3-3",
      },
      {
        id: "gimnasia-lp",
        name: "Gimnasia La Plata",
        primaryColor: "#003DA5",
        secondaryColor: "#FFFFFF",
        rating: 0.4,
        formation: "4-4-2",
      },
      {
        id: "gimnasia-mendoza",
        name: "Gimnasia de Mendoza",
        primaryColor: "#003DA5",
        secondaryColor: "#FFFFFF",
        rating: 0.36,
        formation: "5-3-2",
      },
      {
        id: "huracan",
        name: "Huracán",
        primaryColor: "#FFFFFF",
        secondaryColor: "#C8102E",
        rating: 0.5,
        formation: "4-3-3",
      },
      {
        id: "independiente",
        name: "Independiente",
        primaryColor: "#DA291C",
        secondaryColor: "#FFFFFF",
        rating: 0.85,
        formation: "4-3-3",
      },
      {
        id: "independiente-rivadavia",
        name: "Independiente Rivadavia",
        primaryColor: "#003DA5",
        secondaryColor: "#FFFFFF",
        rating: 0.4,
        formation: "4-4-2",
      },
      {
        id: "instituto",
        name: "Instituto",
        primaryColor: "#DA291C",
        secondaryColor: "#FFFFFF",
        rating: 0.4,
        formation: "4-4-2",
      },
      {
        id: "lanus",
        name: "Lanús",
        primaryColor: "#6F1A1A",
        secondaryColor: "#FFFFFF",
        rating: 0.65,
        formation: "4-3-3",
      },
      {
        id: "newells-old-boys",
        name: "Newell's Old Boys",
        primaryColor: "#C8102E",
        secondaryColor: "#000000",
        rating: 0.6,
        formation: "4-3-3",
      },
      {
        id: "platense",
        name: "Platense",
        primaryColor: "#6B3F1F",
        secondaryColor: "#FFFFFF",
        rating: 0.42,
        formation: "4-4-2",
      },
      {
        id: "racing-club",
        name: "Racing Club",
        primaryColor: "#75AADB",
        secondaryColor: "#FFFFFF",
        rating: 0.85,
        formation: "4-3-3",
      },
      {
        id: "river-plate",
        name: "River Plate",
        primaryColor: "#FFFFFF",
        secondaryColor: "#C8102E",
        rating: 1.0,
        formation: "4-3-3",
      },
      {
        id: "rosario-central",
        name: "Rosario Central",
        primaryColor: "#FFD500",
        secondaryColor: "#003DA5",
        rating: 0.65,
        formation: "4-3-3",
      },
      {
        id: "san-lorenzo",
        name: "San Lorenzo",
        primaryColor: "#003DA5",
        secondaryColor: "#C8102E",
        rating: 0.7,
        formation: "4-3-3",
      },
      {
        id: "sarmiento",
        name: "Sarmiento",
        primaryColor: "#00603F",
        secondaryColor: "#FFFFFF",
        rating: 0.4,
        formation: "5-3-2",
      },
      {
        id: "talleres",
        name: "Talleres",
        primaryColor: "#003DA5",
        secondaryColor: "#FFFFFF",
        rating: 0.7,
        formation: "4-3-3",
      },
      {
        id: "tigre",
        name: "Tigre",
        primaryColor: "#003DA5",
        secondaryColor: "#C8102E",
        rating: 0.45,
        formation: "4-4-2",
      },
      {
        id: "union",
        name: "Unión",
        primaryColor: "#C8102E",
        secondaryColor: "#FFFFFF",
        rating: 0.45,
        formation: "4-4-2",
      },
      {
        id: "velez-sarsfield",
        name: "Vélez Sarsfield",
        primaryColor: "#FFFFFF",
        secondaryColor: "#003DA5",
        rating: 0.75,
        formation: "4-3-3",
      },
    ],
  },
  {
    id: "uy-primera",
    name: "Primera División Uruguai",
    country: "Uruguai",
    tier: 1,
    relegationSlots: 0,
    scheduleSlots: URU_PRIMERA_SLOTS,
    positionPrizes: URU_PRIMERA_PRIZES,
    clubs: [
      {
        id: "albion",
        name: "Albion",
        primaryColor: "#C8102E",
        secondaryColor: "#FFFFFF",
        rating: 0.3,
        formation: "5-3-2",
      },
      {
        id: "boston-river",
        name: "Boston River",
        primaryColor: "#C8102E",
        secondaryColor: "#000000",
        rating: 0.3,
        formation: "4-4-2",
      },
      {
        id: "central-espanol",
        name: "Central Español",
        primaryColor: "#C8102E",
        secondaryColor: "#003DA5",
        rating: 0.3,
        formation: "5-3-2",
      },
      {
        id: "cerro",
        name: "Cerro",
        primaryColor: "#003DA5",
        secondaryColor: "#FFFFFF",
        rating: 0.3,
        formation: "4-4-2",
      },
      {
        id: "cerro-largo",
        name: "Cerro Largo",
        primaryColor: "#009A44",
        secondaryColor: "#000000",
        rating: 0.35,
        formation: "4-4-2",
      },
      {
        id: "danubio",
        name: "Danubio",
        primaryColor: "#C8102E",
        secondaryColor: "#000000",
        rating: 0.4,
        formation: "4-3-3",
      },
      {
        id: "defensor-sporting",
        name: "Defensor Sporting",
        primaryColor: "#5B2C6F",
        secondaryColor: "#FFFFFF",
        rating: 0.45,
        formation: "4-3-3",
      },
      {
        id: "deportivo-maldonado",
        name: "Deportivo Maldonado",
        primaryColor: "#C8102E",
        secondaryColor: "#FFFFFF",
        rating: 0.3,
        formation: "4-4-2",
      },
      {
        id: "juventud",
        name: "Juventud",
        primaryColor: "#FFD500",
        secondaryColor: "#000000",
        rating: 0.3,
        formation: "5-3-2",
      },
      {
        id: "liverpool-uy",
        name: "Liverpool",
        primaryColor: "#003DA5",
        secondaryColor: "#000000",
        rating: 0.55,
        formation: "4-3-3",
      },
      {
        id: "city-torque",
        name: "Montevideo City Torque",
        primaryColor: "#6CABDD",
        secondaryColor: "#FFFFFF",
        rating: 0.5,
        formation: "4-3-3",
      },
      {
        id: "montevideo-wanderers",
        name: "Montevideo Wanderers",
        primaryColor: "#000000",
        secondaryColor: "#FFFFFF",
        rating: 0.4,
        formation: "4-4-2",
      },
      {
        id: "nacional-uy",
        name: "Nacional",
        primaryColor: "#FFFFFF",
        secondaryColor: "#003DA5",
        rating: 0.75,
        formation: "4-3-3",
      },
      {
        id: "penarol",
        name: "Peñarol",
        primaryColor: "#FFD500",
        secondaryColor: "#000000",
        rating: 0.75,
        formation: "4-3-3",
      },
      {
        id: "progreso",
        name: "Progreso",
        primaryColor: "#5B2C6F",
        secondaryColor: "#C8102E",
        rating: 0.32,
        formation: "5-3-2",
      },
      {
        id: "racing-uy",
        name: "Racing",
        primaryColor: "#009A44",
        secondaryColor: "#FFFFFF",
        rating: 0.3,
        formation: "4-4-2",
      },
    ],
  },
  {
    id: "cl-primera",
    name: "Primera División Chile",
    country: "Chile",
    tier: 1,
    relegationSlots: 0,
    scheduleSlots: CHL_PRIMERA_SLOTS,
    positionPrizes: CHL_PRIMERA_PRIZES,
    clubs: [
      {
        id: "audax-italiano",
        name: "Audax Italiano",
        primaryColor: "#009A44",
        secondaryColor: "#FFFFFF",
        rating: 0.4,
        formation: "4-3-3",
      },
      {
        id: "cobresal",
        name: "Cobresal",
        primaryColor: "#FF6900",
        secondaryColor: "#FFFFFF",
        rating: 0.45,
        formation: "4-4-2",
      },
      {
        id: "colo-colo",
        name: "Colo-Colo",
        primaryColor: "#FFFFFF",
        secondaryColor: "#000000",
        rating: 0.75,
        formation: "4-3-3",
      },
      {
        id: "coquimbo-unido",
        name: "Coquimbo Unido",
        primaryColor: "#FFD500",
        secondaryColor: "#000000",
        rating: 0.35,
        formation: "4-4-2",
      },
      {
        id: "deportes-concepcion",
        name: "Deportes Concepción",
        primaryColor: "#5B2C6F",
        secondaryColor: "#FFFFFF",
        rating: 0.35,
        formation: "5-3-2",
      },
      {
        id: "deportes-la-serena",
        name: "Deportes La Serena",
        primaryColor: "#C8102E",
        secondaryColor: "#FFD500",
        rating: 0.3,
        formation: "4-4-2",
      },
      {
        id: "deportes-limache",
        name: "Deportes Limache",
        primaryColor: "#5B2C6F",
        secondaryColor: "#FFFFFF",
        rating: 0.35,
        formation: "5-3-2",
      },
      {
        id: "everton-cl",
        name: "Everton",
        primaryColor: "#FFD500",
        secondaryColor: "#003DA5",
        rating: 0.4,
        formation: "4-4-2",
      },
      {
        id: "huachipato",
        name: "Huachipato",
        primaryColor: "#000000",
        secondaryColor: "#003DA5",
        rating: 0.45,
        formation: "4-3-3",
      },
      {
        id: "nublense",
        name: "Ñublense",
        primaryColor: "#C8102E",
        secondaryColor: "#003DA5",
        rating: 0.35,
        formation: "4-4-2",
      },
      {
        id: "ohiggins",
        name: "O'Higgins",
        primaryColor: "#75AADB",
        secondaryColor: "#FFFFFF",
        rating: 0.4,
        formation: "4-3-3",
      },
      {
        id: "palestino",
        name: "Palestino",
        primaryColor: "#009A44",
        secondaryColor: "#C8102E",
        rating: 0.4,
        formation: "4-3-3",
      },
      {
        id: "union-la-calera",
        name: "Unión La Calera",
        primaryColor: "#C8102E",
        secondaryColor: "#000000",
        rating: 0.35,
        formation: "4-4-2",
      },
      {
        id: "universidad-catolica",
        name: "Universidad Católica",
        primaryColor: "#FFFFFF",
        secondaryColor: "#003DA5",
        rating: 0.7,
        formation: "4-3-3",
      },
      {
        id: "universidad-de-chile",
        name: "Universidad de Chile",
        primaryColor: "#003DA5",
        secondaryColor: "#FFFFFF",
        rating: 0.7,
        formation: "4-3-3",
      },
      {
        id: "universidad-de-concepcion",
        name: "Universidad de Concepción",
        primaryColor: "#FFD500",
        secondaryColor: "#003DA5",
        rating: 0.3,
        formation: "5-3-2",
      },
    ],
  },
  {
    // Liga continental virtual — sem clubes próprios. Os 18 participantes
    // saem em tempo real do tier-1 de cada país (libertadoresParticipants()).
    id: "libertadores",
    name: "Libertadores",
    country: "Continental",
    tier: 1,
    relegationSlots: 0,
    scheduleSlots: [],
    positionPrizes: [],
    clubs: [],
  },
];

export const LIBERTADORES_LEAGUE_ID = "libertadores";

/** Distribuição de vagas por país. Soma 18. */
export const LIBERTADORES_SLOTS_BY_COUNTRY: Record<string, number> = {
  Brasil: 6,
  Argentina: 6,
  Uruguai: 3,
  Chile: 3,
};

/** IDs dos 18 participantes — top N por rating do tier-1 de cada país. */
export function libertadoresParticipants(): string[] {
  const out: string[] = [];
  for (const [country, slots] of Object.entries(LIBERTADORES_SLOTS_BY_COUNTRY)) {
    const tier1 = LEAGUES.find((l) => l.country === country && l.tier === 1);
    if (!tier1) continue;
    const sorted = [...tier1.clubs].sort((a, b) => b.rating - a.rating);
    out.push(...sorted.slice(0, slots).map((c) => c.id));
  }
  return out;
}

export function findLeague(leagueId: string): League | undefined {
  return LEAGUES.find((l) => l.id === leagueId);
}

export function findClub(leagueId: string, clubId: string): Club | undefined {
  return findLeague(leagueId)?.clubs.find((c) => c.id === clubId);
}

const CLUB_BY_ID = new Map<string, Club>();
for (const l of LEAGUES) {
  for (const c of l.clubs) CLUB_BY_ID.set(c.id, c);
}

export function findClubAnywhere(clubId: string): Club | undefined {
  return CLUB_BY_ID.get(clubId);
}

const STADIUM_MIN = 10_000;
const STADIUM_MAX = 80_000;

/**
 * Stadium capacity from 10k to 80k linear with club rating.
 * Rounded to nearest 1k for clean numbers.
 */
export function stadiumCapacity(club: Club): number {
  const raw = STADIUM_MIN + club.rating * (STADIUM_MAX - STADIUM_MIN);
  const clamped = Math.max(STADIUM_MIN, Math.min(STADIUM_MAX, raw));
  return Math.round(clamped / 1000) * 1000;
}

export function getCountryPyramid(country: string): League[] {
  return LEAGUES.filter((l) => l.country === country).sort(
    (a, b) => a.tier - b.tier,
  );
}

export function findLeagueAbove(leagueId: string): League | undefined {
  const cur = findLeague(leagueId);
  if (!cur) return undefined;
  return LEAGUES.find(
    (l) => l.country === cur.country && l.tier === cur.tier - 1,
  );
}

export function findLeagueBelow(leagueId: string): League | undefined {
  const cur = findLeague(leagueId);
  if (!cur) return undefined;
  return LEAGUES.find(
    (l) => l.country === cur.country && l.tier === cur.tier + 1,
  );
}

export function homeLeagueOf(clubId: string): League | undefined {
  return LEAGUES.find((l) => l.clubs.some((c) => c.id === clubId));
}
