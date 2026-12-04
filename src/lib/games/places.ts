/**
 * Places for Pinpoint. Each one is a Wikipedia article whose main photo shows
 * the place (fetched in the browser from Wikipedia's public page-summary API).
 * lat/lon are a fallback; Wikipedia's own coordinates win when it has them.
 */
export type Region = "europe" | "asia" | "africa" | "north-america" | "south-america" | "oceania";

export const REGIONS: Array<{ id: Region; name: string }> = [
  { id: "europe", name: "Europe" },
  { id: "asia", name: "Asia" },
  { id: "africa", name: "Africa" },
  { id: "north-america", name: "North America" },
  { id: "south-america", name: "South America" },
  { id: "oceania", name: "Oceania" },
];

export interface Place {
  /** Wikipedia article title (underscores for spaces). */
  wiki: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  region: Region;
}

const p = (wiki: string, name: string, country: string, lat: number, lon: number, region: Region): Place => ({ wiki, name, country, lat, lon, region });

export const PLACES: Place[] = [
  // Europe
  p("Eiffel_Tower", "Eiffel Tower", "France", 48.8584, 2.2945, "europe"),
  p("Colosseum", "Colosseum", "Italy", 41.8902, 12.4922, "europe"),
  p("Leaning_Tower_of_Pisa", "Leaning Tower of Pisa", "Italy", 43.723, 10.3966, "europe"),
  p("Trevi_Fountain", "Trevi Fountain", "Italy", 41.9009, 12.4833, "europe"),
  p("Sagrada_Família", "Sagrada Família", "Spain", 41.4036, 2.1744, "europe"),
  p("Alhambra", "Alhambra", "Spain", 37.1761, -3.5881, "europe"),
  p("Big_Ben", "Big Ben", "United Kingdom", 51.5007, -0.1246, "europe"),
  p("Tower_Bridge", "Tower Bridge", "United Kingdom", 51.5055, -0.0754, "europe"),
  p("Stonehenge", "Stonehenge", "United Kingdom", 51.1789, -1.8262, "europe"),
  p("Edinburgh_Castle", "Edinburgh Castle", "United Kingdom", 55.9486, -3.1999, "europe"),
  p("Giant's_Causeway", "Giant's Causeway", "United Kingdom", 55.2408, -6.5116, "europe"),
  p("Cliffs_of_Moher", "Cliffs of Moher", "Ireland", 52.9715, -9.4309, "europe"),
  p("Brandenburg_Gate", "Brandenburg Gate", "Germany", 52.5163, 13.3777, "europe"),
  p("Neuschwanstein_Castle", "Neuschwanstein Castle", "Germany", 47.5576, 10.7498, "europe"),
  p("Acropolis_of_Athens", "Acropolis of Athens", "Greece", 37.9715, 23.7257, "europe"),
  p("Meteora", "Meteora", "Greece", 39.7217, 21.6306, "europe"),
  p("Santorini", "Santorini", "Greece", 36.4167, 25.4333, "europe"),
  p("Saint_Basil's_Cathedral", "Saint Basil's Cathedral", "Russia", 55.7525, 37.6231, "europe"),
  p("Peterhof_Palace", "Peterhof Palace", "Russia", 59.8863, 29.9086, "europe"),
  p("Matterhorn", "Matterhorn", "Switzerland / Italy", 45.9763, 7.6586, "europe"),
  p("Atomium", "Atomium", "Belgium", 50.8949, 4.3415, "europe"),
  p("Kinderdijk", "Kinderdijk windmills", "Netherlands", 51.8833, 4.6333, "europe"),
  p("Charles_Bridge", "Charles Bridge", "Czechia", 50.0865, 14.4114, "europe"),
  p("Hallgrímskirkja", "Hallgrímskirkja", "Iceland", 64.1417, -21.9266, "europe"),
  p("Geirangerfjord", "Geirangerfjord", "Norway", 62.1049, 7.094, "europe"),
  p("Mont-Saint-Michel", "Mont-Saint-Michel", "France", 48.6361, -1.5115, "europe"),
  p("Belém_Tower", "Belém Tower", "Portugal", 38.6916, -9.216, "europe"),
  p("Dubrovnik", "Dubrovnik", "Croatia", 42.6507, 18.0944, "europe"),
  p("Plitvice_Lakes_National_Park", "Plitvice Lakes", "Croatia", 44.8654, 15.582, "europe"),
  p("Hungarian_Parliament_Building", "Hungarian Parliament", "Hungary", 47.5071, 19.0457, "europe"),
  p("Hallstatt", "Hallstatt", "Austria", 47.5622, 13.6493, "europe"),
  p("Lake_Bled", "Lake Bled", "Slovenia", 46.3636, 14.0938, "europe"),
  p("Rila_Monastery", "Rila Monastery", "Bulgaria", 42.1333, 23.34, "europe"),
  p("Hagia_Sophia", "Hagia Sophia", "Turkey", 41.0086, 28.9802, "europe"),
  p("Little_Mermaid_(statue)", "The Little Mermaid", "Denmark", 55.6929, 12.5993, "europe"),

  // Asia
  p("Taj_Mahal", "Taj Mahal", "India", 27.1751, 78.0421, "asia"),
  p("Harmandir_Sahib", "Golden Temple", "India", 31.62, 74.8765, "asia"),
  p("Gateway_of_India", "Gateway of India", "India", 18.922, 72.8347, "asia"),
  p("Lotus_Temple", "Lotus Temple", "India", 28.5535, 77.2588, "asia"),
  p("Great_Wall_of_China", "Great Wall of China", "China", 40.4319, 116.5704, "asia"),
  p("Forbidden_City", "Forbidden City", "China", 39.9163, 116.3972, "asia"),
  p("Terracotta_Army", "Terracotta Army", "China", 34.3853, 109.2786, "asia"),
  p("Potala_Palace", "Potala Palace", "China", 29.6578, 91.1169, "asia"),
  p("Zhangjiajie_National_Forest_Park", "Zhangjiajie Forest", "China", 29.3249, 110.4343, "asia"),
  p("Mount_Everest", "Mount Everest", "Nepal / China", 27.9881, 86.925, "asia"),
  p("Mount_Fuji", "Mount Fuji", "Japan", 35.3606, 138.7274, "asia"),
  p("Fushimi_Inari-taisha", "Fushimi Inari Shrine", "Japan", 34.9671, 135.7727, "asia"),
  p("Kinkaku-ji", "Kinkaku-ji (Golden Pavilion)", "Japan", 35.0394, 135.7292, "asia"),
  p("Himeji_Castle", "Himeji Castle", "Japan", 34.8394, 134.6939, "asia"),
  p("Gyeongbokgung", "Gyeongbokgung Palace", "South Korea", 37.5796, 126.977, "asia"),
  p("Taipei_101", "Taipei 101", "Taiwan", 25.034, 121.5645, "asia"),
  p("Angkor_Wat", "Angkor Wat", "Cambodia", 13.4125, 103.867, "asia"),
  p("Wat_Arun", "Wat Arun", "Thailand", 13.7437, 100.4889, "asia"),
  p("Ha_Long_Bay", "Hạ Long Bay", "Vietnam", 20.9101, 107.1839, "asia"),
  p("Shwedagon_Pagoda", "Shwedagon Pagoda", "Myanmar", 16.7984, 96.1495, "asia"),
  p("Bagan", "Bagan", "Myanmar", 21.1717, 94.8585, "asia"),
  p("Petronas_Towers", "Petronas Towers", "Malaysia", 3.1579, 101.7116, "asia"),
  p("Marina_Bay_Sands", "Marina Bay Sands", "Singapore", 1.2834, 103.8607, "asia"),
  p("Borobudur", "Borobudur", "Indonesia", -7.6079, 110.2038, "asia"),
  p("Mount_Bromo", "Mount Bromo", "Indonesia", -7.9425, 112.953, "asia"),
  p("Banaue_Rice_Terraces", "Banaue Rice Terraces", "Philippines", 16.9333, 121.1333, "asia"),
  p("Chocolate_Hills", "Chocolate Hills", "Philippines", 9.8297, 124.1397, "asia"),
  p("Sigiriya", "Sigiriya", "Sri Lanka", 7.957, 80.7603, "asia"),
  p("Registan", "Registan", "Uzbekistan", 39.6547, 66.9758, "asia"),
  p("Burj_Khalifa", "Burj Khalifa", "United Arab Emirates", 25.1972, 55.2744, "asia"),
  p("Sheikh_Zayed_Grand_Mosque", "Sheikh Zayed Grand Mosque", "United Arab Emirates", 24.4128, 54.475, "asia"),
  p("Petra", "Petra", "Jordan", 30.3285, 35.4444, "asia"),
  p("Pamukkale", "Pamukkale", "Turkey", 37.9137, 29.1187, "asia"),
  p("Cappadocia", "Cappadocia", "Turkey", 38.6431, 34.8289, "asia"),

  // Africa
  p("Giza_pyramid_complex", "Pyramids of Giza", "Egypt", 29.9792, 31.1342, "africa"),
  p("Abu_Simbel_temples", "Abu Simbel", "Egypt", 22.3372, 31.6258, "africa"),
  p("Karnak", "Karnak Temple", "Egypt", 25.7188, 32.6573, "africa"),
  p("Chefchaouen", "Chefchaouen", "Morocco", 35.1688, -5.2636, "africa"),
  p("Hassan_II_Mosque", "Hassan II Mosque", "Morocco", 33.6085, -7.6327, "africa"),
  p("Great_Mosque_of_Djenné", "Great Mosque of Djenné", "Mali", 13.9053, -4.5552, "africa"),
  p("Church_of_Saint_George,_Lalibela", "Church of St. George, Lalibela", "Ethiopia", 12.0319, 39.041, "africa"),
  p("Mount_Kilimanjaro", "Mount Kilimanjaro", "Tanzania", -3.0674, 37.3556, "africa"),
  p("Serengeti_National_Park", "Serengeti", "Tanzania", -2.3333, 34.8333, "africa"),
  p("Stone_Town", "Stone Town, Zanzibar", "Tanzania", -6.1622, 39.1921, "africa"),
  p("Victoria_Falls", "Victoria Falls", "Zambia / Zimbabwe", -17.9243, 25.8572, "africa"),
  p("Table_Mountain", "Table Mountain", "South Africa", -33.9628, 18.4098, "africa"),
  p("Blyde_River_Canyon", "Blyde River Canyon", "South Africa", -24.5833, 30.8, "africa"),
  p("Sossusvlei", "Sossusvlei dunes", "Namibia", -24.7333, 15.2833, "africa"),
  p("Fish_River_Canyon", "Fish River Canyon", "Namibia", -27.6, 17.6, "africa"),
  p("Avenue_of_the_Baobabs", "Avenue of the Baobabs", "Madagascar", -20.2508, 44.4183, "africa"),

  // North America
  p("Statue_of_Liberty", "Statue of Liberty", "United States", 40.6892, -74.0445, "north-america"),
  p("Golden_Gate_Bridge", "Golden Gate Bridge", "United States", 37.8199, -122.4783, "north-america"),
  p("Grand_Canyon", "Grand Canyon", "United States", 36.1069, -112.1129, "north-america"),
  p("Mount_Rushmore", "Mount Rushmore", "United States", 43.8791, -103.4591, "north-america"),
  p("Space_Needle", "Space Needle", "United States", 47.6205, -122.3493, "north-america"),
  p("Gateway_Arch", "Gateway Arch", "United States", 38.6247, -90.1848, "north-america"),
  p("Hollywood_Sign", "Hollywood Sign", "United States", 34.1341, -118.3215, "north-america"),
  p("Old_Faithful", "Old Faithful", "United States", 44.4605, -110.8281, "north-america"),
  p("Monument_Valley", "Monument Valley", "United States", 36.998, -110.0985, "north-america"),
  p("Delicate_Arch", "Delicate Arch", "United States", 38.7436, -109.4993, "north-america"),
  p("Niagara_Falls", "Niagara Falls", "Canada / United States", 43.0896, -79.0849, "north-america"),
  p("CN_Tower", "CN Tower", "Canada", 43.6426, -79.3871, "north-america"),
  p("Moraine_Lake", "Moraine Lake", "Canada", 51.3217, -116.186, "north-america"),
  p("Château_Frontenac", "Château Frontenac", "Canada", 46.8119, -71.205, "north-america"),
  p("Chichen_Itza", "Chichén Itzá", "Mexico", 20.6843, -88.5678, "north-america"),
  p("Teotihuacan", "Teotihuacan", "Mexico", 19.6925, -98.8438, "north-america"),

  // South America
  p("Machu_Picchu", "Machu Picchu", "Peru", -13.1631, -72.545, "south-america"),
  p("Vinicunca", "Rainbow Mountain", "Peru", -13.8694, -71.3033, "south-america"),
  p("Christ_the_Redeemer_(statue)", "Christ the Redeemer", "Brazil", -22.9519, -43.2105, "south-america"),
  p("Sugarloaf_Mountain", "Sugarloaf Mountain", "Brazil", -22.9492, -43.1545, "south-america"),
  p("Iguazu_Falls", "Iguazú Falls", "Argentina / Brazil", -25.6953, -54.4367, "south-america"),
  p("Perito_Moreno_Glacier", "Perito Moreno Glacier", "Argentina", -50.4967, -73.1377, "south-america"),
  p("Torres_del_Paine_National_Park", "Torres del Paine", "Chile", -50.9423, -73.4068, "south-america"),
  p("Moai", "Moai of Easter Island", "Chile", -27.1258, -109.277, "south-america"),
  p("Salar_de_Uyuni", "Salar de Uyuni", "Bolivia", -20.1338, -67.4891, "south-america"),
  p("Angel_Falls", "Angel Falls", "Venezuela", 5.9701, -62.5362, "south-america"),
  p("Galápagos_Islands", "Galápagos Islands", "Ecuador", -0.9538, -90.9656, "south-america"),

  // Oceania
  p("Sydney_Opera_House", "Sydney Opera House", "Australia", -33.8568, 151.2153, "oceania"),
  p("Sydney_Harbour_Bridge", "Sydney Harbour Bridge", "Australia", -33.8523, 151.2108, "oceania"),
  p("Uluru", "Uluru", "Australia", -25.3444, 131.0369, "oceania"),
  p("Twelve_Apostles_(Victoria)", "Twelve Apostles", "Australia", -38.6621, 143.1051, "oceania"),
  p("Great_Barrier_Reef", "Great Barrier Reef", "Australia", -18.2871, 147.6992, "oceania"),
  p("Milford_Sound", "Milford Sound", "New Zealand", -44.6414, 167.8974, "oceania"),
  p("Aoraki_/_Mount_Cook", "Aoraki / Mount Cook", "New Zealand", -43.595, 170.1418, "oceania"),
  p("Bora_Bora", "Bora Bora", "French Polynesia", -16.5004, -151.7415, "oceania"),
];
