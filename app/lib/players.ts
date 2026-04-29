import type { Player, PlayerPosition } from "./db";
import {
  rollInjuryProneness,
  rollPhysique,
  rollRecoverySpeed,
  rollStamina,
} from "./injuries";
import { contractEndAt, expectedSalary } from "./salary";

export type Nationality =
  | "BR"
  | "AR"
  | "UY"
  | "CL"
  | "CO"
  | "PY"
  | "ES"
  | "PT"
  | "IT"
  | "FR"
  | "EN"
  | "DE"
  | "NG";

export const NATIONALITY_LABEL: Record<Nationality, string> = {
  BR: "Brasil",
  AR: "Argentina",
  UY: "Uruguai",
  CL: "Chile",
  CO: "Colômbia",
  PY: "Paraguai",
  ES: "Espanha",
  PT: "Portugal",
  IT: "Itália",
  FR: "França",
  EN: "Inglaterra",
  DE: "Alemanha",
  NG: "Nigéria",
};

const BR_FIRST = [
  "Gabriel",
  "Lucas",
  "Matheus",
  "Pedro",
  "Rafael",
  "Rodrigo",
  "Felipe",
  "Bruno",
  "Diego",
  "Eduardo",
  "Caio",
  "Carlos",
  "Alex",
  "Vitor",
  "Henrique",
  "André",
  "Marcelo",
  "Igor",
  "Thiago",
  "Renato",
  "Davi",
  "João",
  "Miguel",
  "Arthur",
  "Bernardo",
  "Leonardo",
  "Daniel",
  "Marcos",
  "Vinícius",
  "Rômulo",
  "Endrick",
  "Estêvão",
  "Yuri",
  "Wesley",
  "Hugo",
  "Léo",
  "Luiz",
  "Paulo",
  "Roberto",
  "Júnior",
  "Ricardo",
  "Murilo",
  "Fabrício",
  "Ronald",
  "Alan",
  "Adriano",
  "Aílton",
  "Alessandro",
  "Alisson",
  "Anderson",
  "Antônio",
  "Augusto",
  "Aurélio",
  "Ayrton",
  "Breno",
  "Cauã",
  "César",
  "Cláudio",
  "Cleber",
  "Cristiano",
  "Davidson",
  "Denilson",
  "Douglas",
  "Edson",
  "Élber",
  "Élton",
  "Emerson",
  "Erick",
  "Ézio",
  "Fábio",
  "Fagner",
  "Fernando",
  "Flávio",
  "Francisco",
  "Gerson",
  "Guilherme",
  "Gustavo",
  "Heitor",
  "Hélio",
  "Hernani",
  "Hulk",
  "Iago",
  "Jadson",
  "Jefferson",
  "Joaquim",
  "Jonas",
  "Jorge",
  "José",
  "Juan",
  "Júlio",
  "Kaio",
  "Kayke",
  "Kaká",
  "Kléber",
  "Levi",
  "Lorenzo",
  "Maicon",
  "Marlon",
  "Mateus",
  "Maurício",
  "Maycon",
  "Michel",
  "Nathan",
  "Nelson",
  "Neto",
  "Nicolas",
  "Otávio",
  "Pablo",
  "Patrick",
  "Paulinho",
  "Philippe",
  "Pierre",
  "Rafinha",
  "Raí",
  "Raphael",
  "Reinaldo",
  "Robinho",
  "Rogério",
  "Romário",
  "Ronaldo",
  "Ronaldinho",
  "Samuel",
  "Sandro",
  "Sávio",
  "Sérgio",
  "Talles",
  "Tárik",
  "Tiago",
  "Túlio",
  "Vagner",
  "Valdir",
  "Valdo",
  "Valter",
  "Wagner",
  "Wallace",
  "Walter",
  "Washington",
  "Wendell",
  "Welington",
  "Wendel",
  "William",
  "Yago",
  "Zico",
  "Zé",
  "Adson",
  "Allano",
  "Allyson",
  "Bryan",
  "Caique",
  "Calebe",
  "Christian",
  "Cleiton",
  "Danilo",
  "Davy",
  "Deyverson",
  "Dudu",
  "Edmilson",
  "Elano",
  "Élvis",
  "Enzo",
  "Estêvam",
  "Everson",
  "Everaldo",
  "Ferraz",
  "Galeano",
  "Geraldo",
  "Giuliano",
  "Hyoran",
  "Italo",
  "Jair",
  "Jhonatan",
  "Joelinton",
  "Joelton",
  "Juninho",
  "Kaike",
  "Klever",
  "Lucca",
  "Luccas",
  "Lyanco",
  "Marcio",
  "Marlos",
  "Matheuzinho",
  "Mauro",
  "Mosquito",
  "Nathanael",
  "Nico",
  "Nikão",
  "Otoniel",
  "Patric",
  "Patryck",
  "Pavón",
  "Pepê",
  "Pituca",
  "Quintero",
  "Rafa",
  "Raniele",
  "Renan",
  "Riquelme",
  "Rodriguinho",
  "Romero",
  "Romildo",
  "Romeu",
  "Romulo",
  "Ruan",
  "Rwan",
  "Saulo",
  "Savarino",
  "Savinho",
  "Tales",
  "Tchê Tchê",
  "Tetê",
  "Tite",
  "Vegetti",
  "Vidal",
  "Vitinho",
  "Walef",
  "Weverton",
  "Yago",
];

const BR_LAST = [
  "Silva",
  "Santos",
  "Oliveira",
  "Souza",
  "Lima",
  "Pereira",
  "Costa",
  "Rodrigues",
  "Ferreira",
  "Almeida",
  "Nascimento",
  "Carvalho",
  "Araújo",
  "Ribeiro",
  "Gomes",
  "Martins",
  "Barbosa",
  "Rocha",
  "Dias",
  "Moreira",
  "Cardoso",
  "Teixeira",
  "Correia",
  "Mendes",
  "Ramos",
  "Moura",
  "Cavalcanti",
  "Cruz",
  "Pinto",
  "Monteiro",
  "Andrade",
  "Vieira",
  "Borges",
  "Castro",
  "Freitas",
  "Pires",
  "Macedo",
  "Marques",
  "Lopes",
  "Magalhães",
  "Brito",
  "Aguiar",
  "Albuquerque",
  "Alencar",
  "Alves",
  "Amaral",
  "Antunes",
  "Aragão",
  "Assis",
  "Azevedo",
  "Bandeira",
  "Baptista",
  "Barros",
  "Batista",
  "Bezerra",
  "Bittencourt",
  "Braga",
  "Cabral",
  "Câmara",
  "Caminha",
  "Campos",
  "Cardozo",
  "Carneiro",
  "Cavalcante",
  "Coelho",
  "Coimbra",
  "Cordeiro",
  "Couto",
  "Cunha",
  "Dantas",
  "Diniz",
  "Domingues",
  "Drummond",
  "Duarte",
  "Esteves",
  "Fagundes",
  "Falcão",
  "Faria",
  "Fernandes",
  "Figueiredo",
  "Fonseca",
  "Fontes",
  "França",
  "Galvão",
  "Garcia",
  "Gaspar",
  "Gonçalves",
  "Guerra",
  "Guimarães",
  "Holanda",
  "Inácio",
  "Jardim",
  "Junqueira",
  "Lacerda",
  "Leal",
  "Leite",
  "Maciel",
  "Maia",
  "Maranhão",
  "Mariano",
  "Matos",
  "Medeiros",
  "Melo",
  "Menezes",
  "Miranda",
  "Mota",
  "Nogueira",
  "Nunes",
  "Pacheco",
  "Padilha",
  "Paiva",
  "Palmeira",
  "Paz",
  "Peixoto",
  "Pessoa",
  "Pimentel",
  "Pontes",
  "Porto",
  "Prado",
  "Quadros",
  "Queiroz",
  "Rangel",
  "Rezende",
  "Rios",
  "Sá",
  "Saraiva",
  "Schmidt",
  "Serra",
  "Siqueira",
  "Soares",
  "Tavares",
  "Tolentino",
  "Torres",
  "Trindade",
  "Valente",
  "Vasconcelos",
  "Vaz",
  "Veloso",
  "Veríssimo",
  "Xavier",
  "Zanetti",
  "Zanin",
  "Abreu",
  "Aleixo",
  "Alfaro",
  "Antônio",
  "Aparecido",
  "Avelar",
  "Bahia",
  "Beraldo",
  "Bezerril",
  "Bonfim",
  "Borba",
  "Botelho",
  "Bueno",
  "Caio",
  "Calixto",
  "Cantelli",
  "Capelinha",
  "Carrilho",
  "Carvalheira",
  "Catarino",
  "Chagas",
  "Cintra",
  "Cipriano",
  "Daher",
  "Damasceno",
  "Damião",
  "Dantas",
  "Delfino",
  "Drago",
  "Esper",
  "Fadini",
  "Falcato",
  "Faleiro",
  "Fava",
  "Felício",
  "Felipe",
  "Filho",
  "Floriano",
  "Frias",
  "Genovês",
  "Goretti",
  "Granato",
  "Grossi",
  "Halfen",
  "Higino",
  "Honório",
  "Iturbe",
  "Jeronimo",
  "Klock",
  "Lordelo",
  "Lourenço",
  "Lugo",
  "Machado",
  "Macieira",
  "Madureira",
  "Magno",
  "Maluf",
  "Manoel",
  "Marinho",
  "Marini",
  "Marquesi",
  "Maron",
  "Mascarenhas",
  "Mascena",
  "Massena",
  "Mattos",
  "Maurício",
  "Mendonça",
  "Mesquita",
  "Modesto",
  "Montalvão",
  "Negromonte",
  "Neves",
  "Niemeyer",
  "Nóbrega",
  "Otaviano",
  "Pádua",
  "Paganini",
  "Pamponet",
  "Paranhos",
  "Parente",
  "Pavanello",
  "Pelegrini",
  "Penna",
  "Petraglia",
  "Pinheiro",
  "Pizarro",
  "Polanski",
  "Pugliese",
  "Rabello",
  "Reis",
  "Roque",
  "Rosa",
  "Rossi",
  "Sabino",
  "Salles",
  "Sampaio",
  "Schurrle",
  "Seixas",
  "Sena",
  "Serafim",
  "Soares",
  "Souto",
  "Souza",
  "Spinassi",
  "Tagliari",
  "Toledo",
  "Vannucchi",
  "Veiga",
  "Vergetti",
  "Verri",
  "Wesley",
  "Zarate",
  "Junior",
  "Pernambucano",
  "Gaúcho",
  "Potiguar",
];

const AR_FIRST = [
  "Lionel", "Diego", "Sergio", "Ángel", "Lautaro", "Julián", "Gonzalo",
  "Emiliano", "Mauro", "Paulo", "Leandro", "Cristian", "Marcos", "Nicolás",
  "Rodrigo", "Federico", "Franco", "Rafael", "Esteban", "Hernán", "Pablo",
  "Javier", "Maximiliano", "Gabriel", "Lucas", "Matías", "Enzo", "Alejandro",
  "Roberto", "Alexis", "Agustín", "Martín", "Ezequiel", "Fabricio", "Iván",
  "Tomás", "Lucas", "Joaquín", "Bautista", "Thiago", "Ramiro", "Valentín",
  "Gastón", "Maximiliano", "Tobías", "Bruno", "Ariel", "Walter", "Ricardo",
];

const AR_LAST = [
  "Messi", "Maradona", "Agüero", "Di María", "Martínez", "Álvarez",
  "Mac Allister", "Romero", "Otamendi", "Dybala", "Lo Celso", "Paredes",
  "Tagliafico", "Acuña", "Fernández", "Pezzella", "Saravia", "Foyth",
  "Pereyra", "Lanzini", "Gómez", "López", "Suárez", "Rojas", "Sosa",
  "Quintero", "Salvio", "Rincón", "Vargas", "Cabral", "Palacios",
  "Buendía", "Correa", "Almirón", "Battaglia", "Domínguez", "Funes Mori",
  "Garay", "Higuaín", "Insúa", "Kannemann", "Lamela", "Mascherano",
  "Nico", "Ocampos", "Pavón", "Redondo", "Simeone", "Tévez", "Veron",
];

const UY_FIRST = [
  "Luis", "Edinson", "Diego", "Federico", "Nicolás", "Maxi", "Sebastián",
  "Cristian", "José", "Rodrigo", "Fernando", "Gastón", "Carlos", "Martín",
  "Matías", "Lucas", "Alejandro", "Bruno", "Darwin", "Ronald", "Manuel",
  "Brian", "Damián", "Gonzalo", "Mauro",
];

const UY_LAST = [
  "Suárez", "Cavani", "Forlán", "Lugano", "Godín", "Cáceres", "Pereira",
  "Rodríguez", "Bentancur", "Valverde", "Núñez", "Araújo", "Olivera",
  "Coates", "Vecino", "Torreira", "De Arrascaeta", "Stuani", "Giménez",
  "Muslera", "Rossi", "Varela", "Pellistri", "Ugarte", "Bielsa",
];

const CL_FIRST = [
  "Alexis", "Arturo", "Eduardo", "Marcelo", "Charles", "Mauricio", "Esteban",
  "Claudio", "Gary", "Pablo", "Vicente", "Diego", "Cristián", "Felipe",
  "Carlos", "Damián", "Ben", "Marcelino", "Jean", "Alfred", "Iván",
];

const CL_LAST = [
  "Sánchez", "Vidal", "Vargas", "Aravena", "Brereton", "Pinilla", "Isla",
  "Bravo", "Medel", "Beausejour", "Pulgar", "Galdames", "Aránguiz",
  "Echeverría", "Salas", "Mena", "Cortés", "Maripán", "Suazo", "Núñez",
];

const CO_FIRST = [
  "Radamel", "James", "Juan", "Falcao", "Yerry", "Davinson", "Luis",
  "Mateus", "Daniel", "Cristian", "Carlos", "Ángel", "Wilmar", "Camilo",
  "Frank", "Mateo", "Iván", "Jhon", "Jefferson", "Duván", "Yerson",
  "Miguel Ángel", "Roger", "Sergio", "Andrés",
];

const CO_LAST = [
  "Falcao", "Rodríguez", "Cuadrado", "Ospina", "Mina", "Sánchez", "Borja",
  "Uribe", "Quintero", "Murillo", "Castaño", "Borré", "Lerma", "Barrios",
  "Sandoval", "Mosquera", "Yepes", "Bacca", "Arias", "Martínez", "Lucumí",
  "Díaz", "Sinisterra", "Cardona",
];

const PY_FIRST = [
  "Roque", "Óscar", "Miguel", "Antonio", "Gustavo", "Carlos", "Ángel",
  "Hernán", "Cristian", "Junior", "Mathías", "Robert", "Damián", "Adrián",
  "Sebastián",
];

const PY_LAST = [
  "Santa Cruz", "Cardozo", "Chilavert", "Caballero", "Romero", "Almirón",
  "Riveros", "Valdez", "Barreto", "Ortigoza", "Vera", "Lezcano", "Bobadilla",
  "Gamarra", "Acuña", "Paredes",
];

const ES_FIRST = [
  "Sergio", "Andrés", "Iker", "Xavi", "David", "Carlos", "Pau", "Marco",
  "Mikel", "Aymeric", "Joselu", "Rodri", "Lamine", "Nico", "Ferran", "Ansu",
  "Álvaro", "Borja", "Dani", "Jordi", "Marc", "Raúl", "Diego", "Mario",
  "Pedri", "Gavi", "Unai", "Iago", "Fabián",
];

const ES_LAST = [
  "Ramos", "Iniesta", "Casillas", "Hernández", "Fàbregas", "Torres",
  "Villa", "Silva", "Reina", "Alonso", "Llorente", "García", "Olmo",
  "Yamal", "Fati", "Morata", "Asensio", "Alba", "Bartra", "Moreno",
  "Carvajal", "Saúl", "Joselu", "Soler", "Pedraza", "Ruiz", "Navas",
  "Pino", "Sarabia",
];

const PT_FIRST = [
  "Cristiano", "Bernardo", "Bruno", "Ruben", "Diogo", "João", "Vitinha",
  "Rafael", "Pepe", "Eder", "Renato", "Nélson", "Gonçalo", "Trincão",
  "Felix", "Nuno", "Tiago", "Ricardo", "André", "Paulo", "Pedro", "Vasco",
  "Sérgio", "Hélder", "Hugo", "Otávio", "Bernardo",
];

const PT_LAST = [
  "Ronaldo", "Silva", "Fernandes", "Dias", "Jota", "Cancelo", "Pepe",
  "Eder", "Sanches", "Semedo", "Ramos", "Neto", "Trincão", "Felix",
  "Mendes", "Tavares", "Rodrigues", "Costa", "Moutinho", "Carvalho",
  "Pereira", "Antunes", "Patrício", "Veloso", "Quaresma",
];

const IT_FIRST = [
  "Lorenzo", "Federico", "Marco", "Giovanni", "Andrea", "Leonardo",
  "Matteo", "Alessandro", "Mattia", "Domenico", "Davide", "Nicolò",
  "Gianluigi", "Manuel", "Stefano", "Giorgio", "Bryan", "Sandro",
  "Roberto", "Francesco", "Gianluca", "Riccardo", "Simone", "Vincenzo",
];

const IT_LAST = [
  "Insigne", "Chiesa", "Verratti", "Donnarumma", "Bonucci", "Chiellini",
  "Locatelli", "Jorginho", "Barella", "Berardi", "Pessina", "Politano",
  "Florenzi", "Spinazzola", "Acerbi", "Bastoni", "Di Lorenzo", "Meret",
  "Calabria", "Tonali", "Cristante", "Pellegrini", "Zaniolo", "Immobile",
];

const FR_FIRST = [
  "Kylian", "Antoine", "Olivier", "Hugo", "Karim", "Paul", "N'Golo",
  "Raphaël", "Aurélien", "Théo", "Lucas", "William", "Christopher",
  "Marcus", "Ousmane", "Jules", "Ferland", "Adrien", "Mike", "Wesley",
  "Steve", "Eduardo", "Florian", "Benjamin", "Moussa",
];

const FR_LAST = [
  "Mbappé", "Griezmann", "Giroud", "Lloris", "Benzema", "Pogba", "Kanté",
  "Varane", "Tchouaméni", "Hernandez", "Saliba", "Coman", "Camavinga",
  "Thuram", "Dembélé", "Koundé", "Mendy", "Rabiot", "Maignan", "Konaté",
  "Diaby", "Aouar", "Lacazette", "Lemar", "Pavard",
];

const EN_FIRST = [
  "Harry", "Jack", "Phil", "Bukayo", "Jude", "Marcus", "Trent", "Declan",
  "James", "Ben", "Kyle", "John", "Jordan", "Raheem", "Tammy", "Mason",
  "Reece", "Aaron", "Conor", "Kalvin", "Bobby", "Joe", "Tyrone", "Cole",
];

const EN_LAST = [
  "Kane", "Grealish", "Foden", "Saka", "Bellingham", "Rashford",
  "Alexander-Arnold", "Rice", "Maddison", "White", "Walker", "Stones",
  "Henderson", "Sterling", "Abraham", "Mount", "James", "Ramsdale",
  "Gallagher", "Phillips", "Pickford", "Watkins", "Toney", "Bowen",
];

const DE_FIRST = [
  "Manuel", "Toni", "Joshua", "Leon", "Florian", "Niclas", "Kai", "Serge",
  "Jamal", "Antonio", "Marc-André", "Robin", "Timo", "Leroy", "İlkay",
  "Thomas", "Marco", "Julian", "Mats", "Niklas", "Lukas", "Pascal",
];

const DE_LAST = [
  "Neuer", "Kroos", "Kimmich", "Goretzka", "Wirtz", "Füllkrug", "Havertz",
  "Gnabry", "Musiala", "Rüdiger", "ter Stegen", "Gosens", "Werner", "Sané",
  "Gündogan", "Müller", "Reus", "Brandt", "Hummels", "Süle", "Götze",
];

const NG_FIRST = [
  "Victor", "Wilfred", "Ahmed", "Samuel", "Alex", "Kelechi", "Joe",
  "Moses", "Ola", "Kenneth", "Frank", "Innocent", "Emmanuel", "Daniel",
  "Nnamdi", "Chuba", "Joshua", "Taiwo", "Calvin", "Maduka",
];

const NG_LAST = [
  "Osimhen", "Ndidi", "Musa", "Chukwueze", "Iwobi", "Iheanacho", "Aribo",
  "Simon", "Aina", "Omeruo", "Onyeka", "Awoniyi", "Bassey", "Akpoguma",
  "Ekong", "Lookman", "Boniface", "Onuachu", "Sanusi",
];

const NAMES: Record<Nationality, { first: string[]; last: string[] }> = {
  BR: { first: BR_FIRST, last: BR_LAST },
  AR: { first: AR_FIRST, last: AR_LAST },
  UY: { first: UY_FIRST, last: UY_LAST },
  CL: { first: CL_FIRST, last: CL_LAST },
  CO: { first: CO_FIRST, last: CO_LAST },
  PY: { first: PY_FIRST, last: PY_LAST },
  ES: { first: ES_FIRST, last: ES_LAST },
  PT: { first: PT_FIRST, last: PT_LAST },
  IT: { first: IT_FIRST, last: IT_LAST },
  FR: { first: FR_FIRST, last: FR_LAST },
  EN: { first: EN_FIRST, last: EN_LAST },
  DE: { first: DE_FIRST, last: DE_LAST },
  NG: { first: NG_FIRST, last: NG_LAST },
};

/**
 * Probability weights for picking a player's nationality given the club's
 * country. Heavier weight on the local nationality, with sprinkles of
 * regional and international imports.
 */
const COUNTRY_WEIGHTS: Record<string, [Nationality, number][]> = {
  Brasil: [
    ["BR", 78],
    ["AR", 5],
    ["UY", 3],
    ["CO", 3],
    ["CL", 2],
    ["PY", 1],
    ["ES", 2],
    ["PT", 2],
    ["IT", 1],
    ["FR", 1],
    ["EN", 1],
    ["NG", 1],
  ],
  Argentina: [
    ["AR", 78],
    ["UY", 5],
    ["BR", 3],
    ["CL", 3],
    ["CO", 3],
    ["PY", 2],
    ["ES", 2],
    ["IT", 2],
    ["PT", 1],
    ["FR", 1],
  ],
};

const FALLBACK_WEIGHTS: [Nationality, number][] = [
  ["BR", 30],
  ["AR", 15],
  ["ES", 10],
  ["PT", 10],
  ["FR", 10],
  ["EN", 10],
  ["IT", 8],
  ["DE", 7],
];

function pickNationality(country: string): Nationality {
  const weights = COUNTRY_WEIGHTS[country] ?? FALLBACK_WEIGHTS;
  const total = weights.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [code, w] of weights) {
    if (r < w) return code;
    r -= w;
  }
  return weights[0][0];
}

const SQUAD: { position: PlayerPosition; count: number }[] = [
  { position: "GK", count: 3 },
  { position: "DF", count: 8 },
  { position: "MF", count: 7 },
  { position: "FW", count: 5 },
];

interface StatBias {
  rit: number;
  fin: number;
  pas: number;
  con: number;
  def: number;
  fis: number;
  gl: number;
}

const STAT_BIAS: Record<PlayerPosition, StatBias> = {
  GK: { rit: -25, fin: -30, pas: -10, con: -15, def: -10, fis: 0, gl: +12 },
  DF: { rit: -3, fin: -12, pas: 0, con: -5, def: +8, fis: +5, gl: -35 },
  MF: { rit: 0, fin: -3, pas: +8, con: +5, def: -3, fis: 0, gl: -35 },
  FW: { rit: +5, fin: +10, pas: 0, con: +5, def: -10, fis: -3, gl: -35 },
};

export function generateSquad(input: {
  saveId: string;
  clubId: string;
  teamRating: number;
  country?: string;
  /** Data atual do save — usada para calcular fim de contrato. */
  currentDate: number;
}): Player[] {
  const { saveId, clubId, teamRating, country = "Brasil", currentDate } = input;
  const now = Date.now();
  const players: Player[] = [];

  for (const slot of SQUAD) {
    for (let i = 0; i < slot.count; i++) {
      players.push(
        makePlayer({
          saveId,
          clubId,
          teamRating,
          country,
          position: slot.position,
          createdAt: now,
          currentDate,
        }),
      );
    }
  }

  return players;
}

function makePlayer(input: {
  saveId: string;
  clubId: string;
  teamRating: number;
  country: string;
  position: PlayerPosition;
  createdAt: number;
  currentDate: number;
}): Player {
  const overall = rollOverall(input.teamRating);
  const bias = STAT_BIAS[input.position];
  const age = rollAge();
  const retirementAge = rollRetirementAge(age);
  const potential = rollPotential(overall, age, input.teamRating);
  const nationality = pickNationality(input.country);
  const physique = rollPhysique();
  const player: Player = {
    id: crypto.randomUUID(),
    saveId: input.saveId,
    clubId: input.clubId,
    name: randomName(nationality),
    nationality,
    position: input.position,
    overall,
    rit: rollStat(overall, bias.rit),
    fin: rollStat(overall, bias.fin),
    pas: rollStat(overall, bias.pas),
    con: rollStat(overall, bias.con),
    def: rollStat(overall, bias.def),
    fis: rollStat(overall, bias.fis),
    gl: rollStat(overall, bias.gl),
    age,
    retirementAge,
    potential,
    createdAt: input.createdAt,
    salary: 0,
    contractUntil: 0,
    physique,
    injuryProneness: rollInjuryProneness(physique),
    recoverySpeed: rollRecoverySpeed(physique),
    stamina: rollStamina(overall),
    condition: 100,
    injury: null,
    fatigueLoad: 0,
    injuriesThisSeason: 0,
  };
  player.salary = expectedSalary(player);
  // Distribuição inicial: 1, 2, 3, 4 ou 5 anos restantes (uniforme).
  const years = 1 + Math.floor(Math.random() * 5);
  player.contractUntil = contractEndAt(input.currentDate, years);
  return player;
}

/**
 * Rolls the potential overall a player can reach. Younger = bigger gap above
 * current overall; older players are already at (or near) their ceiling.
 */
export function rollPotential(
  currentOverall: number,
  age: number,
  teamRating: number,
): number {
  let bonus: number;
  if (age <= 18) bonus = 8 + Math.random() * 17; // 8-25
  else if (age <= 21) bonus = 5 + Math.random() * 13; // 5-18
  else if (age <= 24) bonus = 2 + Math.random() * 9; // 2-11
  else if (age <= 28) bonus = Math.random() * 5; // 0-5
  else if (age <= 32) bonus = Math.random() * 2; // 0-2
  else bonus = 0;
  // Better clubs scout / develop slightly higher ceilings on average.
  bonus += teamRating * 1.5;
  // Generational gem lottery (~0.5%): can push potential into the 90s.
  if (Math.random() < 0.005) bonus += 6 + Math.random() * 8;
  return clamp(Math.round(currentOverall + bonus), currentOverall, 99);
}

function rollAge(): number {
  const noise = gaussian() * 5;
  return clamp(Math.round(26 + noise), 16, 40);
}

function rollRetirementAge(age: number): number {
  const rolled = 35 + Math.floor(Math.random() * 8);
  return clamp(rolled, Math.max(35, age + 1), 42);
}

function rollOverall(teamRating: number): number {
  // Base centers in the median band (60-74). Most players land 60-75.
  const base = 60 + teamRating * 14;
  const noise = gaussian() * 5;
  let raw = base + noise;

  // Talent lottery — long-tail distribution. Each tier requires a
  // progressively rarer roll. Bonus is scaled by teamRating so weaker
  // clubs almost never produce extraordinary players.
  const dice = Math.random();
  let bonus = 0;
  if (dice < 0.001) {
    // Generational (90+): ~0.1% of rolls
    bonus = 18 + Math.random() * 10;
  } else if (dice < 0.01) {
    // Top tier (85-90): ~0.9% of rolls
    bonus = 12 + Math.random() * 6;
  } else if (dice < 0.05) {
    // Very good (80-85): ~4% of rolls
    bonus = 7 + Math.random() * 5;
  } else if (dice < 0.18) {
    // Above average (76-80): ~13% of rolls
    bonus = 3 + Math.random() * 4;
  }

  raw += bonus * (0.4 + teamRating * 0.6);

  return clamp(Math.round(raw), 50, 99);
}

function rollStat(overall: number, bias: number): number {
  const noise = (Math.random() - 0.5) * 8;
  return clamp(Math.round(overall + bias + noise), 20, 99);
}

function randomName(nationality: Nationality): string {
  const set = NAMES[nationality];
  const first = set.first[Math.floor(Math.random() * set.first.length)];
  const last = set.last[Math.floor(Math.random() * set.last.length)];
  return `${first} ${last}`;
}

function gaussian(): number {
  const u = 1 - Math.random();
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function clamp(n: number, min: number, max: number): number {
  if (n < min) return min;
  if (n > max) return max;
  return n;
}
