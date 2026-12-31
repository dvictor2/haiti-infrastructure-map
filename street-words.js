// Every word of the street screen (street-page.js): English, Creole, French, Spanish, Portuguese, always in this order.
// The Creole is the user's own, corrected on 2026-12-24 (docs/homes-plan/texts.md): do not reword it.
const LANG = ['en', 'ht', 'fr', 'es', 'pt'];
export const ORDER = ['water', 'dirty', 'rain', 'power', 'names', 'lights', 'gas', 'trash', 'net', 'fire', 'bus', 'shelter'];

const UI = {
  title: ['How it reaches and leaves your home', 'Kijan yo rive epi soti lakay ou', 'Comment ça arrive chez vous, et en repart', 'Cómo llega a su casa y cómo sale', 'Como chega à sua casa e como sai'],
  sub: ['Tap one. See its path.', 'Peze youn. Gade wout li.', 'Touchez-en un. Voyez son trajet.', 'Toque uno. Vea su recorrido.', 'Toque em um. Veja o caminho.'],
  all: ['All', 'Tout', 'Tous', 'Todos', 'Todos'],
  note: ['A typical street, not a design', 'Yon egzanp lari, se pa yon plan final', 'Une rue type, pas un projet précis', 'Una calle típica, no un diseño', 'Uma rua típica, não um projeto'],
};
// n: the name. s: the steps, one row each.
const SERVICES = {
  water: { n: ['Clean water', 'Dlo pwòp', 'Eau potable', 'Agua potable', 'Água potável'], s: [
    ['Cleaned up on the hill', 'Yo trete dlo a anwo mòn nan', 'Elle est traitée en haut de la colline', 'Se trata en lo alto de la colina', 'É tratada no alto do morro'],
    ['Down a pipe under the street', 'Li desann nan yon tiyo anba lari a', 'Elle descend dans un tuyau sous la rue', 'Baja por un tubo bajo la calle', 'Desce por um cano sob a rua'],
    ['Out of your tap', 'Li soti nan tiyo lakay ou', 'Elle sort de votre robinet', 'Sale por su grifo', 'Sai na sua torneira'],
    ['No pipe yet? A water point close by', 'Poko gen tiyo? Yon pwen dlo tou pre', 'Pas encore de tuyau ? Un point d’eau tout près', '¿Aún no hay tubo? Un punto de agua cerca', 'Ainda sem cano? Um ponto de água por perto'],
  ] },
  dirty: { n: ['Dirty water', 'Dlo sal', 'Eaux usées', 'Aguas sucias', 'Esgoto'], s: [
    ['It leaves the toilet, shower and sink', 'Li soti nan twalèt, douch ak lavabo', 'Elles sortent des toilettes, de la douche et du lavabo', 'Salen del inodoro, la ducha y el lavabo', 'Sai do vaso sanitário, do chuveiro e da pia'],
    ['A big pipe under the street takes it', 'Yon gwo tiyo anba lari a pran l', 'Un gros tuyau sous la rue les emporte', 'Un tubo grande bajo la calle se las lleva', 'Um cano grande sob a rua o leva'],
    ['The plant cleans it', 'Izin nan netwaye l', 'La station les nettoie', 'La planta las limpia', 'A estação o limpa'],
    ['Clean water goes to the sea', 'Dlo pwòp la al nan lanmè', 'L’eau propre va à la mer', 'El agua limpia va al mar', 'A água limpa vai para o mar'],
    ['No pipe? A truck takes it to the plant', 'Pa gen tiyo? Yon kamyon ranmase l sot nan twou, epi pote l ale nan izin nan', 'Pas de tuyau ? Un camion les porte à la station', '¿No hay tubo? Un camión las lleva a la planta', 'Sem cano? Um caminhão o leva para a estação'],
  ] },
  rain: { n: ['Rain', 'Dlo lapli', 'Pluie', 'Lluvia', 'Chuva'], s: [
    ['Rain runs off roofs and streets', 'Dlo a desann sot sou do kay ak nan lari a', 'La pluie coule des toits et des rues', 'La lluvia corre por techos y calles', 'A chuva escorre dos telhados e das ruas'],
    ['It drops into its own drain', 'Li tonbe nan kanal pa l', 'Elle tombe dans son propre canal', 'Cae en su propio canal', 'Cai no seu próprio canal'],
    ['It goes to the sea, never with dirty water', 'L al nan lanmè, li pa janm mele ak dlo sal', 'Elle va à la mer, jamais avec les eaux usées', 'Va al mar, nunca con las aguas sucias', 'Vai para o mar, nunca junto com o esgoto'],
  ] },
  power: { n: ['Electricity', 'Kouran', 'Électricité', 'Electricidad', 'Eletricidade'], s: [
    ['Made by sun, wind and water', 'Se solèy, van ak dlo ki bay li', 'Le soleil, le vent et l’eau la produisent', 'La producen el sol, el viento y el agua', 'Vem do sol, do vento e da água'],
    ['Big lines bring it to town', 'Gwo liy yo mennen l lavil la', 'De grandes lignes l’amènent en ville', 'Grandes líneas la llevan a la ciudad', 'Grandes linhas a levam até a cidade'],
    ['The pole on your street', 'Poto ki nan lari a', 'Le poteau de votre rue', 'El poste de su calle', 'O poste da sua rua'],
    ['Light at home', 'Limyè lakay ou', 'La lumière chez vous', 'Luz en su casa', 'Luz na sua casa'],
  ] },
  names: { n: ['Street names and numbers', 'Non lari ak nimewo kay', 'Noms de rue et numéros', 'Calles y números', 'Ruas e números'], s: [
    ['Every street has a name', 'Chak lari gen non l', 'Chaque rue a un nom', 'Cada calle tiene un nombre', 'Cada rua tem um nome'],
    ['Every home has a number, so help finds you', 'Chak kay gen nimewo l, konsa sekou ka jwenn ou', 'Chaque maison a un numéro : les secours vous trouvent', 'Cada casa tiene un número, así la ayuda lo encuentra', 'Cada casa tem um número, e o socorro encontra você'],
  ] },
  lights: { n: ['Street lights', 'Limyè nan lari', 'Éclairage des rues', 'Luces en la calle', 'Luz na rua'], s: [
    ['A small panel takes the sun all day', 'Yon ti pano pran solèy tout jounen', 'Un petit panneau prend le soleil toute la journée', 'Un panel pequeño toma el sol todo el día', 'Um pequeno painel pega sol o dia todo'],
    ['A battery keeps it', 'Yon batri sere l', 'Une batterie le garde', 'Una batería lo guarda', 'Uma bateria guarda a energia'],
    ['The street is lit all night', 'Lari a klere tout nwit lan', 'La rue est éclairée toute la nuit', 'La calle está iluminada toda la noche', 'A rua fica iluminada a noite toda'],
  ] },
  gas: { n: ['Cooking gas', 'Gaz pou kwit manje', 'Gaz pour cuisiner', 'Gas para cocinar', 'Gás de cozinha'], s: [
    ['A ship brings it', 'Yon bato pote l', 'Un bateau l’apporte', 'Un barco lo trae', 'Um navio o traz'],
    ['It is stored safely by the port', 'Yo sere l an sekirite bò pò a', 'Il est stocké en sécurité près du port', 'Se guarda de forma segura junto al puerto', 'É guardado com segurança perto do porto'],
    ['A truck carries the bottles', 'Yon kamyon pote boutèy yo', 'Un camion transporte les bouteilles', 'Un camión lleva los cilindros', 'Um caminhão leva os botijões'],
    ['The shop near you', 'Boutik ki tou pre w la', 'La boutique près de chez vous', 'La tienda cerca de usted', 'A loja perto de você'],
    ['Your stove', 'Recho lakay ou', 'Votre réchaud', 'Su cocina', 'O seu fogão'],
    ['Later: an electric stove, with power made in Haiti', 'Pita: yon recho elektrik, ak kouran ki fèt ann Ayiti', 'Plus tard : un réchaud électrique, avec du courant produit en Haïti', 'Más adelante: una cocina eléctrica, con energía hecha en Haití', 'Mais tarde: um fogão elétrico, com energia feita no Haiti'],
  ] },
  trash: { n: ['Trash', 'Fatra', 'Déchets', 'Basura', 'Lixo'], s: [
    ['Put it out', 'Mete l deyò', 'Sortez-les', 'Sáquela', 'Coloque para fora'],
    ['The truck picks it up', 'Kamyon an ranmase l', 'Le camion les ramasse', 'El camión la recoge', 'O caminhão recolhe'],
    ['Sorted, and used again', 'Yo triye yo pou yo ka sèvi avèk yo ankò', 'Triés, puis réutilisés', 'Se separa y se vuelve a usar', 'Separado e usado de novo'],
    ['The rest goes to a safe place', 'Rès la al yon kote ki an sekirite', 'Le reste va dans un lieu sûr', 'El resto va a un lugar seguro', 'O resto vai para um lugar seguro'],
  ] },
  net: { n: ['Internet', 'Entènèt', 'Internet', 'Internet', 'Internet'], s: [
    ['It comes by a cable under the sea', 'Li vini nan yon kab anba lanmè', 'Il arrive par un câble sous la mer', 'Llega por un cable bajo el mar', 'Chega por um cabo sob o mar'],
    ['Along the roads', 'Li swiv wout yo', 'Il suit les routes', 'Sigue las carreteras', 'Segue as estradas'],
    ['Under your street', 'Li pase anba lari a', 'Il passe sous votre rue', 'Pasa bajo su calle', 'Passa sob a sua rua'],
    ['Wi-Fi at home', 'Wi-Fi lakay ou', 'Le Wi-Fi chez vous', 'Wi-Fi en su casa', 'Wi-Fi na sua casa'],
  ] },
  fire: { n: ['Fire trucks', 'Ponpye', 'Pompiers', 'Bomberos', 'Bombeiros'], s: [
    ['You call and give your house number', 'Ou rele, ou bay nimewo kay la', 'Vous appelez et donnez votre numéro de maison', 'Usted llama y da el número de su casa', 'Você liga e diz o número da casa'],
    ['The truck leaves the station', 'Kamyon an kite estasyon ponpye a', 'Le camion quitte la caserne', 'El camión sale de la estación', 'O caminhão sai do quartel'],
    ['It takes water here, on your street', 'Li pran dlo la a, nan lari a', 'Il prend l’eau ici, dans votre rue', 'Toma el agua aquí, en su calle', 'Pega água aqui, na sua rua'],
  ] },
  bus: { n: ['Bus to the train', 'Bis pou al nan tren', 'Bus vers le train', 'Autobús al tren', 'Ônibus até o trem'], s: [
    ['Walk from home', 'Ou soti lakay ou apye', 'Partez de chez vous à pied', 'Salga de casa a pie', 'Saia de casa a pé'],
    ['The bus stop', 'Estasyon bis la', 'L’arrêt de bus', 'La parada del autobús', 'O ponto de ônibus'],
    ['The bus', 'Bis la', 'Le bus', 'El autobús', 'O ônibus'],
    ['The train station', 'Estasyon tren an', 'La gare', 'La estación de tren', 'A estação de trem'],
  ] },
  shelter: { n: ['Storm shelter', 'Abri siklòn', 'Abri cyclone', 'Refugio de tormenta', 'Abrigo de tempestade'], s: [
    ['A storm is coming: leave early', 'Siklòn ap vini: pati bonè', 'Un cyclone arrive : partez tôt', 'Viene una tormenta: salga temprano', 'Vem uma tempestade: saia cedo'],
    ['The school is strong and open to all', 'Lekòl la solid, li louvri pou tout moun', 'L’école est solide et ouverte à tous', 'La escuela es fuerte y abierta a todos', 'A escola é forte e aberta a todos'],
  ] },
};
// The words in one language: { title, sub, all, note, water: { n, s: [] }, ... }
export function wordsIn(code) {
  const i = Math.max(0, LANG.indexOf(code)), out = {};
  for (const k in UI) out[k] = UI[k][i];
  for (const k in SERVICES) out[k] = { n: SERVICES[k].n[i], s: SERVICES[k].s.map((x) => x[i]) };
  return out;
}

const DRAWN = {
  water: '<path d="M12 3s6.5 7 6.5 11.3A6.5 6.5 0 0 1 5.5 14.300C5.500 10 12 3 12 3Z"/>',
  dirty: '<path d="M5 3h5v8H5ZM5 11h14c0 4-2.500 6-5.500 6.500V21H8v-4C6 16 5 14 5 11Z"/>',
  rain: '<path d="M7 14a4 4 0 0 1 .5-8A5 5 0 0 1 17 7a3.500 3.500 0 0 1 0 7M8 17l-1 3M12.500 17l-1 3M17 17l-1 3"/>',
  power: '<path d="M13 3 5.500 13.500H11L10 21l8-11h-5.500Z"/>',
  names: '<path d="M12 21V9M4 4h13l3 2.500L17 9H4Z"/>',
  lights: '<path d="M7 21V5h8M13 5h5l1 3h-7ZM15.500 11v2M12.500 10.500 11 12M18.500 10.500 20 12"/>',
  gas: '<rect x="7" y="8" width="10" height="13" rx="3.500"/><path d="M10 8V5h4v3M8.500 21h7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6.500 7l1 14h9l1-14M10 11v6M14 11v6"/>',
  net: '<path d="M3.500 9.500a12 12 0 0 1 17 0M6.500 13a8 8 0 0 1 11 0M9.500 16.300a3.800 3.800 0 0 1 5 0"/><circle cx="12" cy="19.500" r=".8"/>',
  fire: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2.500 1.500-4 2.500-5 .5 1.500 1 2 2 2.500C11 9 10.500 6 12 3Z"/>',
  bus: '<rect x="5" y="4" width="14" height="14" rx="3"/><path d="M5 12h14M8 18v2.500M16 18v2.500M8.500 15h.01M15.500 15h.01"/>',
  shelter: '<path d="M3.500 11 12 4l8.500 7M6 9.500V20h12V9.500M10 20v-5h4v5"/>',
};
export const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DRAWN[k]}</svg>`;
