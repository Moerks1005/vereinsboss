export interface LeagueBlueprint {
  id: string;
  name: string;
  shortName: string;
  tier: number;
  region: string;
  isLocalCluster?: boolean;
  isAmateur: boolean;
  promotionSpots: number;
  promotionPlayoffSpots: number;
  relegationPlayoffSpots: number;
  relegationSpots: number;
  teamCount: number;
}

export interface ClubBlueprint {
  id: string;
  name: string;
  shortName: string;
  town: string;
  stadiumName: string;
  primaryColor: string;
  secondaryColor: string;
  leagueId: string;
}

export const KREISLIGA_OPTIONS: { id: string; name: string; region: string }[] = [
  { id: 'kl_wue_1', name: 'Kreisliga Würzburg 1', region: 'Raum Würzburg Nord/West' },
  { id: 'kl_wue_2', name: 'Kreisliga Würzburg 2', region: 'Raum Würzburg Süd/Ost' },
  { id: 'kl_sw_1', name: 'Kreisliga Schweinfurt 1', region: 'Raum Schweinfurt' },
  { id: 'kl_msp', name: 'Kreisliga Main-Spessart', region: 'Main-Spessart' },
  { id: 'kl_rhoen', name: 'Kreisliga Rhön', region: 'Rhön & Bad Kissingen' },
  { id: 'kl_ab', name: 'Kreisliga Aschaffenburg', region: 'Untermain & Aschaffenburg' },
];

export const LEAGUE_BLUEPRINTS: LeagueBlueprint[] = [
  {
    id: 'ger_1',
    name: '1. Deutsche Liga',
    shortName: '1. Liga',
    tier: 1,
    region: 'Deutschland',
    isAmateur: false,
    promotionSpots: 0,
    promotionPlayoffSpots: 0,
    relegationPlayoffSpots: 1,
    relegationSpots: 2,
    teamCount: 18,
  },
  {
    id: 'ger_2',
    name: '2. Deutsche Liga',
    shortName: '2. Liga',
    tier: 2,
    region: 'Deutschland',
    isAmateur: false,
    promotionSpots: 2,
    promotionPlayoffSpots: 1,
    relegationPlayoffSpots: 1,
    relegationSpots: 2,
    teamCount: 18,
  },
  {
    id: 'ger_3',
    name: '3. Profiliga',
    shortName: '3. Liga',
    tier: 3,
    region: 'Deutschland',
    isAmateur: false,
    promotionSpots: 2,
    promotionPlayoffSpots: 1,
    relegationPlayoffSpots: 0,
    relegationSpots: 4,
    teamCount: 20,
  },
  {
    id: 'bay_rl',
    name: 'Regionalliga Bayern',
    shortName: 'RL Bayern',
    tier: 4,
    region: 'Bayern',
    isAmateur: false,
    promotionSpots: 1,
    promotionPlayoffSpots: 0,
    relegationPlayoffSpots: 0,
    relegationSpots: 3,
    teamCount: 18,
  },
  {
    id: 'bay_bln',
    name: 'Bayernliga Nord',
    shortName: 'BL Nord',
    tier: 5,
    region: 'Nordbayern',
    isAmateur: true,
    promotionSpots: 1,
    promotionPlayoffSpots: 1,
    relegationPlayoffSpots: 0,
    relegationSpots: 3,
    teamCount: 18,
  },
  {
    id: 'bay_llnw',
    name: 'Landesliga Bayern Nordwest',
    shortName: 'LL NW',
    tier: 6,
    region: 'Unterfranken & Oberfranken West',
    isAmateur: true,
    promotionSpots: 1,
    promotionPlayoffSpots: 1,
    relegationPlayoffSpots: 0,
    relegationSpots: 3,
    teamCount: 18,
  },
  {
    id: 'ufr_bzlw',
    name: 'Bezirksliga Unterfranken West',
    shortName: 'BZL Ufr W',
    tier: 7,
    region: 'Unterfranken West',
    isAmateur: true,
    promotionSpots: 1,
    promotionPlayoffSpots: 1,
    relegationPlayoffSpots: 0,
    relegationSpots: 3,
    teamCount: 16,
  },
  {
    id: 'kl_wue_1',
    name: 'Kreisliga Würzburg 1',
    shortName: 'KL WÜ 1',
    tier: 8,
    region: 'Raum Würzburg Nord/West',
    isLocalCluster: true,
    isAmateur: true,
    promotionSpots: 1,
    promotionPlayoffSpots: 1,
    relegationPlayoffSpots: 0,
    relegationSpots: 2,
    teamCount: 14,
  },
  {
    id: 'kl_wue_2',
    name: 'Kreisliga Würzburg 2',
    shortName: 'KL WÜ 2',
    tier: 8,
    region: 'Raum Würzburg Süd/Ost',
    isLocalCluster: true,
    isAmateur: true,
    promotionSpots: 1,
    promotionPlayoffSpots: 1,
    relegationPlayoffSpots: 0,
    relegationSpots: 2,
    teamCount: 14,
  },
  {
    id: 'kl_sw_1',
    name: 'Kreisliga Schweinfurt 1',
    shortName: 'KL SW 1',
    tier: 8,
    region: 'Raum Schweinfurt',
    isLocalCluster: true,
    isAmateur: true,
    promotionSpots: 1,
    promotionPlayoffSpots: 1,
    relegationPlayoffSpots: 0,
    relegationSpots: 2,
    teamCount: 14,
  },
  {
    id: 'kl_msp',
    name: 'Kreisliga Main-Spessart',
    shortName: 'KL MSP',
    tier: 8,
    region: 'Main-Spessart',
    isLocalCluster: true,
    isAmateur: true,
    promotionSpots: 1,
    promotionPlayoffSpots: 1,
    relegationPlayoffSpots: 0,
    relegationSpots: 2,
    teamCount: 14,
  },
  {
    id: 'kl_rhoen',
    name: 'Kreisliga Rhön',
    shortName: 'KL Rhön',
    tier: 8,
    region: 'Rhön & Bad Kissingen',
    isLocalCluster: true,
    isAmateur: true,
    promotionSpots: 1,
    promotionPlayoffSpots: 1,
    relegationPlayoffSpots: 0,
    relegationSpots: 2,
    teamCount: 14,
  },
  {
    id: 'kl_ab',
    name: 'Kreisliga Aschaffenburg',
    shortName: 'KL AB',
    tier: 8,
    region: 'Untermain & Aschaffenburg',
    isLocalCluster: true,
    isAmateur: true,
    promotionSpots: 1,
    promotionPlayoffSpots: 1,
    relegationPlayoffSpots: 0,
    relegationSpots: 2,
    teamCount: 14,
  },
];

type RawClubTuple = [
  name: string,
  shortName: string,
  town: string,
  stadiumName: string,
  primaryColor: string,
  secondaryColor: string,
];

const RAW_CLUBS_BY_LEAGUE: Record<string, RawClubTuple[]> = {
  // Tier 1: 1. Deutsche Liga (18)
  ger_1: [
    ['FC Isar München', 'FCI', 'München', 'Isar-Arena', '#c8102e', '#ffffff'],
    ['Borussia Westfalen 09', 'BWE', 'Dortmund', 'Westfalenpark-Stadion', '#f5c518', '#111111'],
    ['SV Werkself Rheinland', 'SVR', 'Leverkusen', 'Rhein-Werk-Arena', '#d11920', '#111111'],
    ['SC Messestadt Leipzig', 'SCM', 'Leipzig', 'Messestadion', '#dd0741', '#ffffff'],
    ['1. FC Rhein-Main', 'FCRM', 'Frankfurt', 'Stadion am Stadtwald', '#e1000f', '#111111'],
    ['VfB Neckar', 'VFB', 'Stuttgart', 'Neckarpark-Arena', '#e32219', '#ffffff'],
    ['SC Schwarzwald Süd', 'SWS', 'Freiburg', 'Dreisam-Park', '#cc0000', '#111111'],
    ['SV Weserstadt', 'SVW', 'Bremen', 'Weserufer-Stadion', '#1d9053', '#ffffff'],
    ['VfL Autostadt', 'VFL', 'Wolfsburg', 'Allerpark-Arena', '#65b32e', '#ffffff'],
    ['Borussia Niederrhein', 'BNR', 'Mönchengladbach', 'Niederrhein-Park', '#111111', '#ffffff'],
    ['FSV Rheinhessen 05', 'FSV', 'Mainz', 'Rheinhessen-Arena', '#c3141e', '#ffffff'],
    ['FC Lechstadt', 'FCL', 'Augsburg', 'Lechfeld-Stadion', '#ba3733', '#15803d'],
    ['1. FC Spreewald', 'FCS', 'Berlin', 'Alte Förster-Arena', '#d4011d', '#ffffff'],
    ['TSG Kraichgau', 'TSG', 'Sinsheim', 'Kraichgau-Arena', '#1c63b7', '#ffffff'],
    ['VfL Ruhrtal 48', 'VFR', 'Bochum', 'Ruhrtal-Stadion', '#005ca9', '#ffffff'],
    ['FC Brenztal', 'FCB', 'Heidenheim', 'Schlossberg-Arena', '#e2001a', '#003d7c'],
    ['SV Elbstadt', 'SVE', 'Hamburg', 'Elbufer-Stadion', '#005ba9', '#ffffff'],
    ['1. FC Domstadt', 'FCD', 'Köln', 'Dompark-Stadion', '#ed1c24', '#ffffff'],
  ],

  // Tier 2: 2. Deutsche Liga (18)
  ger_2: [
    ['FC Ruhrpott 04', 'FCR', 'Gelsenkirchen', 'Zechen-Arena', '#004d9d', '#ffffff'],
    ['SC Hauptstadt 92', 'SCH', 'Berlin', 'Olympiapark-West', '#005ca9', '#ffffff'],
    ['1. FC Noris Franken', 'FCN', 'Nürnberg', 'Noris-Stadion', '#941428', '#ffffff'],
    ['SV Leine 96', 'SVL', 'Hannover', 'Leinepark-Arena', '#1d8348', '#111111'],
    ['Fortuna Rheinufer', 'FRU', 'Düsseldorf', 'Rheinufer-Arena', '#e2001a', '#ffffff'],
    ['SC Hafenstadt', 'SHS', 'Hamburg', 'Kiez-Stadion', '#623b2a', '#ffffff'],
    ['SV Förde', 'SVF', 'Kiel', 'Förde-Stadion', '#0055a4', '#e30613'],
    ['1. FC Pfalzwald', 'FCP', 'Kaiserslautern', 'Pfalzberg-Stadion', '#c8102e', '#ffffff'],
    ['KSC Fächerstadt', 'KSC', 'Karlsruhe', 'Wildpark-Stadion', '#0055a4', '#ffffff'],
    ['SV Börde', 'SVB', 'Magdeburg', 'Elbe-Arena', '#005ba9', '#ffffff'],
    ['SC Paderquelle', 'SCP', 'Paderborn', 'Pader-Arena', '#005ba9', '#111111'],
    ['SpVgg Kleeblatt Fürth', 'SPV', 'Fürth', 'Ronhof-Park', '#009640', '#ffffff'],
    ['SV Bergstraße 98', 'SV98', 'Darmstadt', 'Böllen-Stadion', '#004e9e', '#ffffff'],
    ['Eintracht Löwenstadt', 'ELS', 'Braunschweig', 'Oker-Stadion', '#ffde00', '#005ca9'],
    ['SV Saarbrücker Land', 'SVS', 'Saarbrücken', 'Saarpark-Stadion', '#111111', '#ffffff'],
    ['SSV Donaustadt', 'SSV', 'Ulm', 'Donau-Stadion', '#111111', '#ffffff'],
    ['SC Münsterland 06', 'SCM', 'Münster', 'Hammer-Stadion', '#008b45', '#111111'],
    ['SSV Ratisbona', 'SSR', 'Regensburg', 'Ratisbona-Arena', '#e30613', '#ffffff'],
  ],

  // Tier 3: 3. Profiliga (20)
  ger_3: [
    ['SG Elbflorenz', 'SGE', 'Dresden', 'Elbflorenz-Stadion', '#ffd500', '#111111'],
    ['TSV Giesing 60', 'TSV', 'München', 'Grünwalder Park', '#0072bc', '#ffffff'],
    ['FC Ostseeküste', 'FCO', 'Rostock', 'Ostsee-Stadion', '#0055a4', '#ffffff'],
    ['DSC Teutoburg', 'DSC', 'Bielefeld', 'Alm-Stadion', '#004e9e', '#111111'],
    ['SV Taunus-Rhein', 'SVT', 'Wiesbaden', 'Taunus-Arena', '#e2001a', '#111111'],
    ['FC Schanzer Donau', 'FSD', 'Ingolstadt', 'Schanzer Park', '#111111', '#e30613'],
    ['SV Sandhausen-Hardt', 'SVH', 'Sandhausen', 'Hardtwald-Stadion', '#111111', '#ffffff'],
    ['RW Ruhrstadt', 'RWR', 'Essen', 'Hafenstraßen-Park', '#e30613', '#ffffff'],
    ['FC Erzgebirgskamm', 'FCE', 'Aue', 'Erzgebirgs-Arena', '#5b2c6f', '#ffffff'],
    ['SC Verler Land', 'SCV', 'Verl', 'Poststraße-Arena', '#111111', '#ffffff'],
    ['SV Kurpfalz', 'SVK', 'Mannheim', 'Kurpfalz-Stadion', '#005ca9', '#111111'],
    ['FC Lausitz', 'FCL', 'Cottbus', 'Lausitz-Stadion', '#e30613', '#ffffff'],
    ['VfL Osnabrücker Land', 'VFO', 'Osnabrück', 'Brücken-Stadion', '#5b2c6f', '#ffffff'],
    ['SpVgg Haching-Süd', 'SHS', 'Unterhaching', 'Alpenvorland-Park', '#e30613', '#0055a4'],
    ['FC Viktoria Rechtsrhein', 'FVR', 'Köln', 'Höhenberg-Park', '#e30613', '#111111'],
    ['SV Saartal', 'SVS', 'Saarbrücken', 'Ludwigspark-West', '#0055a4', '#111111'],
    ['TSV Alemannia Dreiländereck', 'TAD', 'Aachen', 'Tivoli-Park', '#ffd500', '#111111'],
    ['MSV Niederrhein-West', 'MSV', 'Duisburg', 'Wedau-Stadion', '#005ba9', '#ffffff'],
    ['1. FC Mainfranken Würzburg', 'FMW', 'Würzburg', 'Dallenberg-Stadion', '#e30613', '#ffffff'],
    ['FC Schnüdel 05', 'FCS', 'Schweinfurt', 'Sachs-Stadion', '#008b45', '#ffffff'],
  ],

  // Tier 4: Regionalliga Bayern (18)
  bay_rl: [
    ['SpVgg Wagnerstadt Bayreuth', 'SPB', 'Bayreuth', 'Hans-Walter-Park', '#ffd500', '#111111'],
    ['SV Viktoria Untermain', 'SVU', 'Aschaffenburg', 'Schönbusch-Stadion', '#0055a4', '#ffffff'],
    ['TSV Aubstadt-Grabfeld', 'TSV', 'Aubstadt', 'NGN-Sportpark', '#e30613', '#111111'],
    ['FC Domberg Bamberg', 'FDB', 'Bamberg', 'Fuchs-Park-Stadion', '#5b2c6f', '#ffffff'],
    ['FV Illertal', 'FVI', 'Illertissen', 'Vöhlin-Stadion', '#005ca9', '#ffffff'],
    ['SV Salzach Burghausen', 'SVB', 'Burghausen', 'Wacker-Arena-Ost', '#111111', '#ffffff'],
    ['TSV Buchbach-Isen', 'TBI', 'Buchbach', 'SMR-Sportplatz', '#e30613', '#ffffff'],
    ['DJK Vilzing-Cham', 'DJK', 'Vilzing', 'Manfred-Zollner-Park', '#ffd500', '#111111'],
    ['SpVgg Ansbach-Rezat', 'SPA', 'Ansbach', 'Xaver-Bertsch-Park', '#008b45', '#ffffff'],
    ['FC Memmingen Allgäu', 'FCM', 'Memmingen', 'Allgäu-Arena', '#e30613', '#ffffff'],
    ['TSV Schwaben Lech', 'TSL', 'Augsburg', 'Ernst-Lehner-Stadion', '#5b2c6f', '#ffffff'],
    ['SpVgg Hankofen-Gäuboden', 'SHG', 'Hankofen', 'Maierhofer-Platz', '#e30613', '#ffffff'],
    ['FC Türkgücü Isar', 'FTI', 'München', 'Heimstetten-Park', '#c8102e', '#ffffff'],
    ['SV Schalding-Donau', 'SSD', 'Passau', 'Reuthinger Weg', '#008b45', '#ffffff'],
    ['VfB Eichstätt Altmühl', 'VFE', 'Eichstätt', 'Liqui-Moly-Park', '#008b45', '#ffffff'],
    ['SV Heimstetten-Ost', 'SHO', 'Kirchheim', 'Sportpark Heimstetten', '#0055a4', '#ffffff'],
    ['TSV Rosenheim Inn', 'TRI', 'Rosenheim', 'Jahnstadion am Inn', '#e30613', '#ffffff'],
    ['FC Pipinsried Dachau', 'FPD', 'Pipinsried', 'Stadion an der Reichertshausener', '#ffd500', '#0055a4'],
  ],

  // Tier 5: Bayernliga Nord (18)
  bay_bln: [
    ['TSV Abtswind Steigerwald', 'TSA', 'Abtswind', 'Kräuter-Arena', '#008b45', '#ffffff'],
    ['TSV Großbardorf Grabfeld', 'TSG', 'Großbardorf', 'Bioenergie-Arena', '#0055a4', '#ffffff'],
    ['Würzburger FV Zellerau', 'WFV', 'Würzburg', 'Sepp-Endres-Sportanlage', '#0055a4', '#ffffff'],
    ['TSV Karlburg Main', 'TSK', 'Karlburg', 'Sportgelände am Main', '#e30613', '#ffffff'],
    ['FC Coburg Veste', 'FCC', 'Coburg', 'Dr.-Stocke-Stadion', '#e30613', '#111111'],
    ['SpVgg Hof Saale', 'SPH', 'Hof', 'Grüne Au', '#ffd500', '#111111'],
    ['DJK Gebenbach Oberpfalz', 'DJG', 'Gebenbach', 'Urspring-Sportpark', '#0055a4', '#ffffff'],
    ['ASV Cham Regen', 'ASC', 'Cham', 'Kappenberger-Stadion', '#e30613', '#ffffff'],
    ['DJK Ammerthal', 'DJA', 'Ammerthal', 'Sportplatz Ammerthal', '#008b45', '#ffffff'],
    ['ASV Neumarkt Jura', 'ASN', 'Neumarkt', 'Deininger Weg', '#e30613', '#111111'],
    ['SC Eltersdorf Regnitz', 'SCE', 'Erlangen', 'Elsner-Sportpark', '#0055a4', '#ffffff'],
    ['ATSV Erlangen', 'ATS', 'Erlangen', 'Büchenbach-Stadion', '#e30613', '#ffffff'],
    ['SpVgg Weiden Max-Reger', 'SPW', 'Weiden', 'Wasserwerk-Stadion', '#0055a4', '#111111'],
    ['SV Fortuna Regensburg-Nord', 'SFR', 'Regensburg', 'Islinger Weg', '#e30613', '#ffffff'],
    ['TSV Kornburg Rednitz', 'TKR', 'Nürnberg', 'Sportpark Kornburg', '#008b45', '#ffffff'],
    ['SC Feucht Zeidler', 'SCF', 'Feucht', 'Waldstadion Feucht', '#0055a4', '#ffffff'],
    ['FC Ingolstadt-Nord', 'FIN', 'Ingolstadt', 'Sportanlage Nord', '#111111', '#e30613'],
    ['SSV Jahn-Ost', 'SJO', 'Regensburg', 'Kaulbachweg', '#e30613', '#ffffff'],
  ],

  // Tier 6: Landesliga Bayern Nordwest (18)
  bay_llnw: [
    ['FT Schweinfurt Maibach', 'FTS', 'Schweinfurt', 'Sportanlage Maibacher Höhe', '#e30613', '#ffffff'],
    ['TSV Rottendorf', 'TSR', 'Rottendorf', 'Sportgelände am Grasholz', '#0055a4', '#ffffff'],
    ['FC Fuchsstadt Saale', 'FCF', 'Fuchsstadt', 'Kohlenberg-Stadion', '#008b45', '#ffffff'],
    ['SV Alemannia Haibach', 'SVH', 'Haibach', 'Stadion am Hohen Kreuz', '#008b45', '#ffffff'],
    ['TuS Frammersbach Spessart', 'TUF', 'Frammersbach', 'Orber Straße', '#0055a4', '#ffffff'],
    ['SV Vatan Spor Untermain', 'SVV', 'Aschaffenburg', 'Kleine Schönbuschallee', '#e30613', '#ffffff'],
    ['TuS Röllbach', 'TUR', 'Röllbach', 'Sportplatz Röllbach', '#ffd500', '#111111'],
    ['DJK Schwebenried-Schwemmelsbach', 'DJS', 'Schwebenried', 'Sportanlage Schwebenried', '#008b45', '#ffffff'],
    ['TSV Mönchröden', 'TSM', 'Rödental', 'Wildpark Mönchröden', '#0055a4', '#ffffff'],
    ['FC Lichtenfels Korbstadt', 'FCL', 'Lichtenfels', 'Karl-Fleschutz-Stadion', '#e30613', '#ffffff'],
    ['TSV Schammelsdorf', 'TSS', 'Litzendorf', 'Sportplatz Schammelsdorf', '#008b45', '#ffffff'],
    ['DJK Don Bosco Wildensorg', 'DJW', 'Bamberg', 'Rudi-Ziegler-Sportanlage', '#ffd500', '#0055a4'],
    ['FC Sand am Main', 'FCS', 'Sand am Main', 'Seestadion', '#0055a4', '#ffffff'],
    ['SV Dampfach Steigerwald', 'SVD', 'Dampfach', 'Sportgelände Dampfach', '#e30613', '#111111'],
    ['TG Höchberg', 'TGH', 'Höchberg', 'Waldsportplatz Höchberg', '#0055a4', '#ffffff'],
    ['1. FC Geesdorf', 'FCG', 'Geesdorf', 'Sportplatz Geesdorf', '#008b45', '#ffffff'],
    ['TuS Leider Untermain', 'TUL', 'Aschaffenburg', 'Sportplatz Leider', '#e30613', '#ffffff'],
    ['SV Erlenbach am Main', 'SVE', 'Erlenbach', 'Waldstadion Erlenbach', '#0055a4', '#ffffff'],
  ],

  // Tier 7: Bezirksliga Unterfranken West (16)
  ufr_bzlw: [
    ['SV Veitshöchheim', 'SVV', 'Veitshöchheim', 'Sportanlage am Hofgarten', '#0055a4', '#ffffff'],
    ['TSV Lohr am Main', 'TSL', 'Lohr am Main', 'Mainlände-Stadion', '#e30613', '#ffffff'],
    ['FV Karlstadt', 'FVK', 'Karlstadt', 'Sportgelände am Saupurzel', '#008b45', '#ffffff'],
    ['TV Marktheidenfeld', 'TVM', 'Marktheidenfeld', 'Marokko-Sportplatz', '#0055a4', '#ffffff'],
    ['SV Kürnach', 'SVK', 'Kürnach', 'Sportanlage Kürnach', '#e30613', '#ffffff'],
    ['TSV Lengfeld', 'TSG', 'Würzburg', 'Sportpark Lengfeld', '#008b45', '#ffffff'],
    ['FC Kitzingen Siedlung', 'FCK', 'Kitzingen', 'Siedler-Stadion', '#ffd500', '#111111'],
    ['SV Geroldshausen', 'SVG', 'Geroldshausen', 'Sportplatz Geroldshausen', '#0055a4', '#ffffff'],
    ['TSV Pflaumheim', 'TSP', 'Großostheim', 'Sportgelände Pflaumheim', '#008b45', '#ffffff'],
    ['FC Viktoria Mömlingen', 'FVM', 'Mömlingen', 'Mümlingtal-Sportplatz', '#e30613', '#ffffff'],
    ['SV Elsava Elsenfeld', 'SVE', 'Elsenfeld', 'Elsava-Stadion', '#0055a4', '#ffffff'],
    ['FSV Wörth am Main', 'FSV', 'Wörth am Main', 'Main-Sportplatz', '#e30613', '#111111'],
    ['TSV Großheubach', 'TGH', 'Großheubach', 'Sportgelände am Engelberg', '#008b45', '#ffffff'],
    ['FC Bürgstadt', 'FCB', 'Bürgstadt', 'Centgrafen-Sportplatz', '#0055a4', '#ffffff'],
    ['SV Hösbach-Bahnhof', 'SVH', 'Hösbach', 'Sportplatz Hösbach', '#ffd500', '#111111'],
    ['FC Oberafferbach', 'FCO', 'Johannesberg', 'Höhen-Sportplatz', '#e30613', '#ffffff'],
  ],

  // Tier 8 Local Cluster: Kreisliga Würzburg 1 (14) — Raum Würzburg Nord/West
  kl_wue_1: [
    ['TSV Estenfeld', 'TSE', 'Estenfeld', 'Sportplatz an der Kürnach', '#0055a4', '#ffffff'],
    ['ASV Rimpar', 'ASR', 'Rimpar', 'Sportgelände am Schloss', '#e30613', '#ffffff'],
    ['SV Waldbrunn', 'SVW', 'Waldbrunn', 'Waldsportplatz Waldbrunn', '#008b45', '#ffffff'],
    ['TSV Güntersleben', 'TSG', 'Güntersleben', 'Sportanlage am Dürrbach', '#0055a4', '#ffffff'],
    ['FV Thüngersheim', 'FVT', 'Thüngersheim', 'Weinberg-Sportplatz', '#e30613', '#ffffff'],
    ['SV Erlabrunn', 'SVE', 'Erlabrunn', 'Mainwiesen-Sportplatz', '#008b45', '#ffffff'],
    ['TSV Margetshöchheim', 'TSM', 'Margetshöchheim', 'Sportplatz am Mainsteg', '#ffd500', '#111111'],
    ['FC Zell am Main', 'FCZ', 'Zell am Main', 'Kloster-Sportplatz', '#0055a4', '#ffffff'],
    ['SV Waldbüttelbrunn', 'SVB', 'Waldbüttelbrunn', 'Sumpfler-Sportplatz', '#e30613', '#ffffff'],
    ['TSV Uettingen', 'TSU', 'Uettingen', 'Aalbach-Sportplatz', '#008b45', '#ffffff'],
    ['SV Helmstadt', 'SVH', 'Helmstadt', 'Sportgelände Helmstadt', '#0055a4', '#ffffff'],
    ['FV Holzkirchen-Remlingen', 'FHR', 'Holzkirchen', 'Klosterwiesen-Platz', '#e30613', '#111111'],
    ['TSV Unterpleichfeld', 'TUP', 'Unterpleichfeld', 'Pleichach-Sportplatz', '#008b45', '#ffffff'],
    ['SV Bergtheim', 'SVT', 'Bergtheim', 'Sportanlage Bergtheim', '#ffd500', '#0055a4'],
  ],

  // Tier 8 Local Cluster: Kreisliga Würzburg 2 (14) — Raum Würzburg Süd/Ost
  kl_wue_2: [
    ['SG Randersacker', 'SGR', 'Randersacker', 'Sonnenstuhl-Sportplatz', '#e30613', '#ffffff'],
    ['FC Ochsenfurt Main', 'FCO', 'Ochsenfurt', 'Mainbrücke-Sportplatz', '#0055a4', '#ffffff'],
    ['SV Eibelstadt', 'SVE', 'Eibelstadt', 'Weintor-Sportplatz', '#008b45', '#ffffff'],
    ['TSV Sommerhausen', 'TSS', 'Sommerhausen', 'Sportplatz am Maintor', '#ffd500', '#111111'],
    ['FV Giebelstadt', 'FVG', 'Giebelstadt', 'Florian-Geyer-Sportplatz', '#0055a4', '#ffffff'],
    ['TSV Reichenberg', 'TSR', 'Reichenberg', 'Guttenberger Sportplatz', '#e30613', '#ffffff'],
    ['SV Heidingsfeld', 'SVH', 'Würzburg', 'Sportplatz am Wiesenweg', '#008b45', '#ffffff'],
    ['SB Versbach', 'SBV', 'Würzburg', 'Pleichachtal-Platz', '#0055a4', '#ffffff'],
    ['TSV Theilheim', 'TST', 'Theilheim', 'Jakobsberg-Sportplatz', '#e30613', '#ffffff'],
    ['SV Biebelried', 'SVB', 'Biebelried', 'Sportgelände Biebelried', '#008b45', '#ffffff'],
    ['TSV Frickenhausen', 'TSF', 'Frickenhausen', 'Kapellenberg-Platz', '#ffd500', '#111111'],
    ['FV Aub Gollachtal', 'FVA', 'Aub', 'Gollach-Sportplatz', '#0055a4', '#ffffff'],
    ['SV Röttingen Tauber', 'SVR', 'Röttingen', 'Taubertal-Sportplatz', '#e30613', '#ffffff'],
    ['TSV Kleinrinderfeld', 'TSK', 'Kleinrinderfeld', 'Sportplatz am Wald', '#008b45', '#ffffff'],
  ],

  // Tier 8 Local Cluster: Kreisliga Schweinfurt 1 (14)
  kl_sw_1: [
    ['FC Gerolzhofen', 'FCG', 'Gerolzhofen', 'Steigerwald-Stadion', '#0055a4', '#ffffff'],
    ['TSV Werneck', 'TSW', 'Werneck', 'Schlosspark-Sportplatz', '#008b45', '#ffffff'],
    ['SV Bergrheinfeld', 'SVB', 'Bergrheinfeld', 'Mainauen-Sportplatz', '#e30613', '#ffffff'],
    ['TSV Grafenrheinfeld', 'TSG', 'Grafenrheinfeld', 'Kulturhallen-Platz', '#0055a4', '#ffffff'],
    ['SV Sennfeld', 'SVS', 'Sennfeld', 'Sportanlage am See', '#ffd500', '#111111'],
    ['TSV Gochsheim', 'TGO', 'Gochsheim', 'Reichsdorf-Sportplatz', '#008b45', '#ffffff'],
    ['DJK Niederwerrn', 'DJN', 'Niederwerrn', 'Werrntal-Sportplatz', '#e30613', '#ffffff'],
    ['SV Poppenhausen', 'SVP', 'Poppenhausen', 'Sportplatz Poppenhausen', '#0055a4', '#ffffff'],
    ['FC Wasserlosen', 'FCW', 'Wasserlosen', 'Sportgelände Wasserlosen', '#008b45', '#ffffff'],
    ['TSV Geldersheim', 'TGE', 'Geldersheim', 'Gaden-Sportplatz', '#e30613', '#ffffff'],
    ['SV Euerbach-Kützberg', 'SVE', 'Euerbach', 'Sportplatz Euerbach', '#0055a4', '#ffffff'],
    ['FV Volkach Mainschleife', 'FVV', 'Volkach', 'Mainschleifen-Arena', '#ffd500', '#0055a4'],
    ['TSV Kolitzheim', 'TSK', 'Kolitzheim', 'Sportplatz Kolitzheim', '#008b45', '#ffffff'],
    ['SV Stammheim', 'SVM', 'Stammheim', 'Weinberg-Arena Stammheim', '#e30613', '#111111'],
  ],

  // Tier 8 Local Cluster: Kreisliga Main-Spessart (14)
  kl_msp: [
    ['FV Gemünden-Seifriedsburg', 'FVG', 'Gemünden', 'Dreiflüsse-Sportplatz', '#0055a4', '#ffffff'],
    ['SV Retzbach', 'SVR', 'Retzbach', 'Benediktus-Sportplatz', '#e30613', '#ffffff'],
    ['TSV Zellingen', 'TSZ', 'Zellingen', 'Mainufer-Sportplatz', '#008b45', '#ffffff'],
    ['FV Arnstein', 'FVA', 'Arnstein', 'Werntal-Stadion', '#0055a4', '#ffffff'],
    ['TSV Partenstein', 'TSP', 'Partenstein', 'Lohrtal-Sportplatz', '#ffd500', '#111111'],
    ['SV Burgsinn', 'SVB', 'Burgsinn', 'Sinngrund-Sportplatz', '#008b45', '#ffffff'],
    ['FC Kreuzwertheim', 'FCK', 'Kreuzwertheim', 'Mainbrücke-Platz', '#e30613', '#ffffff'],
    ['TSV Lengfurt', 'TSL', 'Triefenstein', 'Klosterblick-Platz', '#0055a4', '#ffffff'],
    ['SV Hafenlohr', 'SVH', 'Hafenlohr', 'Hafenlohrtal-Sportplatz', '#008b45', '#ffffff'],
    ['FV Eußenheim-Gambach', 'FVE', 'Eußenheim', 'Werntal-Platz', '#e30613', '#ffffff'],
    ['TSV Himmelstadt', 'TSH', 'Himmelstadt', 'Weihnachtsdorf-Sportplatz', '#0055a4', '#ffffff'],
    ['SV Rodenbach', 'SRO', 'Lohr am Main', 'Sportplatz Rodenbach', '#ffd500', '#111111'],
    ['FC Gössenheim', 'FCG', 'Gössenheim', 'Homburg-Sportplatz', '#008b45', '#ffffff'],
    ['TSV Neustadt am Main', 'TSN', 'Neustadt am Main', 'Abtei-Sportplatz', '#e30613', '#111111'],
  ],

  // Tier 8 Local Cluster: Kreisliga Rhön (14)
  kl_rhoen: [
    ['VfL Bad Neustadt', 'VFN', 'Bad Neustadt', 'Saaletal-Stadion', '#0055a4', '#ffffff'],
    ['FC Bad Kissingen 06', 'FBK', 'Bad Kissingen', 'Kurpark-Sportplatz', '#e30613', '#ffffff'],
    ['SV Hammelburg', 'SVH', 'Hammelburg', 'Saaleck-Sportplatz', '#008b45', '#ffffff'],
    ['TSV Münnerstadt', 'TSM', 'Münnerstadt', 'Lauer-Stadion', '#ffd500', '#111111'],
    ['FC Bad Brückenau', 'FBB', 'Bad Brückenau', 'Sinntal-Sportplatz', '#0055a4', '#ffffff'],
    ['SV Mellrichstadt', 'SVM', 'Mellrichstadt', 'Streutal-Sportplatz', '#e30613', '#ffffff'],
    ['TSV Bischofsheim Rhön', 'TSB', 'Bischofsheim', 'Kreuzberg-Sportplatz', '#008b45', '#ffffff'],
    ['FV Ostheim vor der Rhön', 'FVO', 'Ostheim', 'Kirchenburg-Platz', '#0055a4', '#ffffff'],
    ['SV Fladungen', 'SVF', 'Fladungen', 'Rhön-Sportplatz', '#e30613', '#ffffff'],
    ['TSV Bad Königshofen', 'TBK', 'Bad Königshofen', 'Grabfeld-Stadion', '#008b45', '#ffffff'],
    ['DJK Salz-Mühlbach', 'DJS', 'Salz', 'Sportgelände Salz', '#ffd500', '#111111'],
    ['SV Oberthulba', 'SVO', 'Oberthulba', 'Thulbatal-Sportplatz', '#0055a4', '#ffffff'],
    ['TSV Burkardroth', 'TBU', 'Burkardroth', 'Schwarze-Berge-Platz', '#e30613', '#111111'],
    ['FC Eibstadt 05', 'FCE', 'Saal an der Saale', 'Sportplatz Eibstadt', '#008b45', '#ffffff'],
  ],

  // Tier 8 Local Cluster: Kreisliga Aschaffenburg (14)
  kl_ab: [
    ['FC Alzenau-Hörstein', 'FCA', 'Alzenau', 'Kahlgründer Sportplatz', '#0055a4', '#ffffff'],
    ['SV Großostheim', 'SVG', 'Großostheim', 'Bachgau-Stadion', '#e30613', '#ffffff'],
    ['TSV Kleinostheim', 'TSK', 'Kleinostheim', 'Mainpark-Sportplatz', '#008b45', '#ffffff'],
    ['FV Stockstadt am Main', 'FVS', 'Stockstadt', 'Gersprenz-Sportplatz', '#ffd500', '#111111'],
    ['SV Mainaschaff', 'SVM', 'Mainaschaff', 'Mainparksee-Platz', '#0055a4', '#ffffff'],
    ['TSV Goldbach', 'TSG', 'Goldbach', 'Aschaff-Sportplatz', '#e30613', '#ffffff'],
    ['FC Laufach', 'FCL', 'Laufach', 'Laufachtal-Platz', '#008b45', '#ffffff'],
    ['SV Sailauf', 'SVS', 'Sailauf', 'Sportanlage Sailauf', '#0055a4', '#ffffff'],
    ['TSV Bessenbach', 'TSB', 'Bessenbach', 'Spessart-Sportplatz', '#e30613', '#ffffff'],
    ['FV Sulzbach am Main', 'FSU', 'Sulzbach', 'Main-Sportanlage Sulzbach', '#008b45', '#ffffff'],
    ['SV Niedernberg', 'SVN', 'Niedernberg', 'Honisch-Sportplatz', '#ffd500', '#111111'],
    ['TSV Kahl am Main', 'TKA', 'Kahl am Main', 'Waldsee-Sportplatz', '#0055a4', '#ffffff'],
    ['FC Mömbris', 'FCM', 'Mömbris', 'Kahltal-Arena', '#e30613', '#111111'],
    ['SV Schöllkrippen', 'SVK', 'Schöllkrippen', 'Oberer Kahlgrund-Platz', '#008b45', '#ffffff'],
  ],
};

function slugifyId(prefix: string, idx: number, name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 20);
  return `${prefix}_${String(idx + 1).padStart(2, '0')}_${clean}`;
}

export const CLUB_BLUEPRINTS: ClubBlueprint[] = Object.entries(RAW_CLUBS_BY_LEAGUE).flatMap(
  ([leagueId, entries]) =>
    entries.map(([name, shortName, town, stadiumName, primaryColor, secondaryColor], idx) => ({
      id: slugifyId(leagueId, idx, name),
      name,
      shortName,
      town,
      stadiumName,
      primaryColor,
      secondaryColor,
      leagueId,
    })),
);

export const GERMAN_FIRST_NAMES: string[] = [
  'Lukas', 'Jonas', 'Felix', 'Leon', 'Tim', 'Julian', 'Niklas', 'Maximilian',
  'Philipp', 'Jan', 'Fabian', 'Tobias', 'Sebastian', 'Moritz', 'Simon', 'Florian',
  'Daniel', 'Dominik', 'Marcel', 'Patrick', 'Kevin', 'Dennis', 'Christian', 'Stefan',
  'Michael', 'Andreas', 'Markus', 'Matthias', 'Alexander', 'Benjamin', 'David', 'Paul',
  'Luca', 'Finn', 'Noah', 'Elias', 'Ben', 'Luis', 'Jannis', 'Nils',
  'Timo', 'Marco', 'Sandro', 'Bastian', 'Christoph', 'Johannes', 'Benedikt', 'Kilian',
  'Korbinian', 'Valentin', 'Quirin', 'Xaver', 'Anton', 'Jakob', 'Hannes', 'Lennart',
  'Robin', 'Marius', 'Hendrik', 'Sven', 'Pascal', 'Nico', 'Yannick', 'Manuel',
  'Sascha', 'Oliver', 'Martin', 'Thomas', 'Peter', 'Jörg', 'Bernd', 'Heiko',
];

export const GERMAN_LAST_NAMES: string[] = [
  'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker',
  'Schulz', 'Hoffmann', 'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf',
  'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hofmann', 'Hartmann',
  'Lange', 'Schmitt', 'Werner', 'Schmitz', 'Krause', 'Meier', 'Lehmann', 'Schmid',
  'Schulze', 'Maier', 'Köhler', 'Herrmann', 'König', 'Walter', 'Mayer', 'Huber',
  'Kaiser', 'Fuchs', 'Peters', 'Lang', 'Scholz', 'Möller', 'Weiß', 'Jung',
  'Hahn', 'Schubert', 'Vogel', 'Friedrich', 'Keller', 'Günther', 'Frank', 'Berger',
  'Winkler', 'Roth', 'Beck', 'Lorenz', 'Baumann', 'Franke', 'Albrecht', 'Schuster',
  'Ludwig', 'Böhm', 'Winter', 'Kraus', 'Martin', 'Schumacher', 'Krämer', 'Vogt',
  'Stein', 'Jäger', 'Otto', 'Sommer', 'Groß', 'Seidel', 'Heinrich', 'Brandt',
  'Haas', 'Schreiber', 'Graf', 'Dietrich', 'Ziegler', 'Kuhn', 'Kühn', 'Pohl',
  'Engel', 'Horn', 'Busch', 'Bergmann', 'Voigt', 'Sauer', 'Arnold', 'Wolff',
  'Pfeiffer', 'Reuter', 'Weigand', 'Ebert', 'Geiger', 'Götz', 'Hermann', 'Brunner',
];
