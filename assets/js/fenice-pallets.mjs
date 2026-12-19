// Cartons par palette. Sources La Fenice
// • Fichier usine du 06/11/2026, Foglio1, colonnes BTES /PAL, M2/BTE et M2/PAL.
// • Cersaie 2026 et Wall & Polished Tile 2026/27, pages indiquées dans fenice-packaging.json.
// • Fiches sur lafenicegc.com/wp-content/uploads/pdf/ — cat-outside.pdf p. 2,
//   cat-polveri-vietresi.pdf p. 7, cat-resinart-wall.pdf p. 5, cat-segesta.pdf p. 8.
//   cat-x-beton.pdf p. 8 et cat-touch.pdf p. 12.
// Clé stable du conditionnement, puis quantité par boîte (m² ou ml), pièces,
// cartons par palette ou déclinaisons séparées si le coloris ou la réf. compte.
const pallets = {
  // allure
  'lfp-b7213f20da33cd5c32': [2.88, 2, 24],
  'lfp-1b98a4ff34a8425f2c': [1.44, 2, 35],
  'lfp-d60999b5e0567dcb04': [1.62, 2, 45],
  // amazing
  'lfp-4f3e11269e575bd5d9': [7.2, 6, 40],
  'lfp-7dcaf300c7b833824a': [6.0, 10, 48],
  'lfp-caa54cd3856d825165': [1.44, 8, 32],
  'lfp-2e8987e9d22adc1adc': [1.44, 2, 35],
  'lfp-8131bc2897e66dd957': [1.44, 2, 35],
  'lfp-987466e34ec9706e63': [1.44, 4, 30],
  'lfp-caa0cd0a12ff53ef56': [0.99, 22, [[30, "Avorio"], [60, "Antracite", "Bianco", "Grigio"]]],
  'lfp-d10ce2abd4fe667aa8': [0.99, 22, 60],
  // antique-aurea
  'lfp-05ace6b1e4687f2f65': [6.0, 10, 48],
  'lfp-44dc82d4f6f71832ae': [0.6, 60, 60],
  'lfp-d014ca311d5a244718': [1.26, 14, 60],
  'lfp-86be9e88371f2d827b': [1.44, 8, 32],
  'lfp-54a83de5fc410a4546': [1.44, 2, 35],
  'lfp-fc63dc66790e4d71a6': [1.44, 4, 30],
  'lfp-9fbd1cac2647840fc8': [0.72, 32, 72],
  'lfp-8997e7eaee0aa10eee': [1.62, 2, 45],
  // apache
  'lfp-e293f82733ff7e0c20': [1.32, 7, 60],
  'lfp-e91905a947d9da0082': [1.32, 7, 60],
  // aspen
  'lfp-15c82d50f6c92f3ef1': [7.2, 6, 40],
  'lfp-e8d53d572b9011d927': [1.44, 6, 36],
  'lfp-72cf0199cdfc68af6c': [1.44, 4, 30],
  'lfp-24c130c2f00a60a204': [0.72, 32, 72],
  'lfp-142772ddfb802172f1': [0.99, 22, 60],
  // beton-wall
  'lfp-0f66cae54a1667f18a': [1.35, 5, 60],
  // bianchi
  'lfp-91cad5111ecb4d84da': [1.0, 100, 96],
  'lfp-42df36977bb3528e2d': [1.0, 25, 100],
  'lfp-c8d5ba6b9c9a1790d7': [1.62, 9, 60],
  'lfp-6c0db939d4c1aab3de': [1.35, 5, 64],
  'lfp-aacc7db92d4eda03e3': [1.08, 4, 64],
  // briccole
  'lfp-d52816f9f403ad1bed': [1.44, 6, 36],
  'lfp-f2dc15c289380d697e': [1.44, 6, 36],
  'lfp-6766b128751adde55b': [1.44, 4, 42],
  'lfp-53d6a917c422be831f': [1.62, 2, 45],
  // calacatta-gold
  'lfp-224ad2439e7fec2225': [1.44, 2, 28],
  // calcarea
  'lfp-90bf44e250772a5af8': [7.2, 6, 40],
  'lfp-6ff4f05b52b6e31766': [6.0, 10, 48],
  'lfp-a74bc20285cf31dc8d': [9.0, 10, 60],
  'lfp-b672f83c61a1ea0afd': [1.44, 8, 32],
  'lfp-f0e276a8b33075200f': [1.44, 8, 32],
  'lfp-7ecc03dca1d034b172': [1.44, 2, 35],
  'lfp-aafe0275dbfb9e43dd': [1.44, 2, 35],
  'lfp-e93687aa1e471022ab': [1.44, 2, [[30, "Grigio Scuro"], [35, "Beige", "Grigio"]]],
  'lfp-3f8e00b7594785142b': [1.44, 4, 30],
  'lfp-9ea4bbff245384456f': [1.44, 4, 30],
  'lfp-2fdf1f01ff4f66196b': [1.62, 2, 45],
  // circus
  'lfp-02bd83c9e5b1df0495': [6.0, 10, 48],
  'lfp-18ca0680c568048657': [1.44, 2, 35],
  'lfp-ac8056e97865cb0777': [1.44, 4, 30],
  // city-loft
  'lfp-70bff5b177cbf370d6': [2.88, 2, 24],
  'lfp-a9e2188f7bb4c12aab': [1.44, 2, 35],
  'lfp-83369245931ea692e5': [1.44, 4, 30],
  // core
  'lfp-3d0f4954f6fb07c439': [7.2, 6, 40],
  'lfp-052e094b7ceb6cb2ba': [6.0, 10, 48],
  'lfp-0ebb93df85e898b4ba': [1.17, 13, 48],
  'lfp-77163fc6a6a27bdfdc': [1.44, 8, 32],
  'lfp-6870870640b5f5bb6d': [1.44, 2, [[30, "Taupe"], [35, "Grey", "Silver"]]],
  'lfp-fa90e7cb6483d8d584': [1.44, 2, 35],
  'lfp-586c639786130abe85': [1.44, 4, 30],
  // cromie-2-0
  'lfp-db5306e7cc48b45532': [1.0, 25, 96],
  // docks-25
  'lfp-98dfb888070190928b': [1.32, 7, 60],
  // dolmen
  'lfp-055f46f498811fd763': [6.0, 10, 48],
  'lfp-ca68fedadf507ddc6a': [1.44, 8, 32],
  'lfp-6f2a928f4be72a8c32': [1.44, 2, 35],
  'lfp-7370c55ba6cad2ac27': [1.44, 4, 30],
  'lfp-27098ac92b22dcddb7': [1.53, 3, 32],
  'lfp-a2231758f8366284ee': [1.53, 3, 32],
  // easy
  'lfp-ecf9f73e6530eef0cc': [1.5, 15, 48],
  // emotion
  'lfp-a004f6a2aced818c9b': [1.08, 9, 64],
  // etoile
  'lfp-bf22675168198b6e25': [6.0, 10, 60],
  'lfp-e5f2a801571304d682': [2.88, 2, 24],
  'lfp-adc05a2b33e5e42d94': [1.44, 2, 35],
  'lfp-f91f953e6d5c8b91ce': [1.44, 4, 30],
  // ever
  'lfp-6f84e77d80c9773d80': [6.15, 10, 48],
  'lfp-d819ae468499931b5c': [1.32, 7, 40],
  'lfp-e635ce3aa233be3524': [1.32, 7, 40],
  'lfp-f431ccce5674d1ec35': [1.52, 8, 60],
  'lfp-9de4058a9ce7f1f135': [1.51, 4, 30],
  // fiordi
  'lfp-5f3ca318d5576ca1cf': [1.32, 7, 60],
  // flash
  'lfp-07c1ffeb9cce6860ff': [1.44, 2, 28],
  'lfp-78240b861b58d6c295': [1.44, 4, 36],
  // gate
  'lfp-5afe1f96f8d565f448': [1.5, 15, 48],
  // genesis
  'lfp-c878925b90445ed953': [6.0, 10, 48],
  'lfp-813683f8315e09ad13': [1.44, 8, 32],
  'lfp-5c9b1c26f79dc584b0': [1.44, 2, 35],
  'lfp-9b4f53cf657d79a9dc': [1.44, 2, 35],
  'lfp-2b327ae4f02b5af439': [1.44, 4, 30],
  // glowood
  'lfp-e0a0d97e5ec84058ba': [7.2, 6, 40],
  'lfp-a9f605522a474adfec': [1.44, 6, 36],
  // heritage
  'lfp-391d5e5bbc2869cef9': [1.26, 14, 60],
  'lfp-faf3a389db58a8b62d': [1.44, 4, 30],
  'lfp-e3ce944b427a8d8b9a': [0.72, 32, 72],
  // hollywood
  'lfp-552ffde74864525f11': [7.2, 6, 40],
  'lfp-4069e588218cb89a86': [1.44, 6, 36],
  'lfp-57dffab3ab3ed05337': [1.44, 6, [[32, "Almond (120KI005R)"], [36, "Almond (120KI026R)", "Beige", "Walnut", "White"]]],
  'lfp-54996540300453079f': [1.44, 4, [[32, "White (12HO005)"], [40, "Almond (12HO006)"], [42, "Almond (12HO011)", "Beige", "Walnut", "White (12HO010)"]]],
  'lfp-8592c8acfd024747e6': [1.44, 4, [[36, "Walnut", "White"], [42, "Almond", "Beige"]]],
  // il-travertino
  'lfp-ec951b5b2342d689c7': [2.88, 2, 24],
  'lfp-1c14e19c903f52cf15': [1.44, 2, 35],
  'lfp-68d6f3e9e411156e44': [1.44, 2, 35],
  'lfp-b61c1754880c511dd3': [1.44, 2, 35],
  // imperial-grey
  'lfp-12f28df63904e80fcb': [1.44, 2, 28],
  // jungle-wall
  'lfp-6ff0d77c2db344d346': [1.08, 9, 64],
  // lapis
  'lfp-39e4627b8978d194dc': [6.0, 10, 48],
  'lfp-e8402349514eae7e02': [9.0, 10, 60],
  'lfp-13f93851efaf37419c': [1.44, 8, 32],
  'lfp-087efbb72be5259ea6': [1.44, 2, 35],
  'lfp-366f54124982424545': [1.44, 2, 35],
  'lfp-6cb3cb5fedc0c290ac': [1.44, 4, 30],
  'lfp-ec1a201c252e02d225': [1.44, 4, 30],
  'lfp-7760f92a4e350da593': [1.62, 2, 45],
  // le-doghe
  'lfp-0bd449ef52788949d9': [7.2, 6, 40],
  'lfp-1533422027261efa29': [1.44, 6, 36],
  'lfp-dae91414c9908644c2': [1.44, 6, 36],
  'lfp-4899e52ef42b025470': [1.44, 4, 42],
  'lfp-d275023fbaff36978e': [1.44, 4, 36],
  'lfp-9d8f15ca5f7fbaf5d4': [1.44, 2, 35],
  'lfp-02292bc7a228ac35a3': [1.62, 2, 45],
  // lifestile
  'lfp-7dd781df38d3d7a7dd': [1.44, 2, 35],
  // lime-evolution
  'lfp-b64961b18e78f963d9': [6.0, 10, 48],
  'lfp-429941403a9089b7b1': [2.88, 2, 24],
  'lfp-7c285ee0de8b9ee08a': [2.88, 2, 24],
  'lfp-32abd4e9f94678a23d': [1.44, 8, 32],
  'lfp-54e7b3823041331537': [1.44, 2, 35],
  'lfp-8a3350086e9d818f36': [1.44, 2, 35],
  'lfp-93fe64f071481250f6': [1.44, 2, 35],
  'lfp-dbb8a7e26817e0d70c': [1.44, 4, 30],
  'lfp-5253015616a6f04505': [1.62, 2, 45],
  'lfp-f0572c71ad3cf4b1a1': [1.62, 2, 45],
  // lithos
  'lfp-9c221ce11a7e909b88': [6.0, 10, 48],
  'lfp-0b21846548394b64f3': [1.44, 8, 32],
  'lfp-90a76411d3680269d7': [1.44, 8, 32],
  'lfp-7b2964216bc8e8b4c0': [1.44, 6, 40],
  'lfp-8eabb1c4000e582823': [1.44, 6, 40],
  'lfp-1334da4f24525e82b3': [1.44, 2, 35],
  'lfp-45a4d5879ddcf85d8c': [1.44, 2, 35],
  'lfp-46ab20d976fc11bd9e': [1.44, 2, 35],
  'lfp-f591e7b1c15b9c625c': [1.44, 2, 35],
  'lfp-1ca5355b710703f3af': [1.44, 4, 30],
  'lfp-5d25cfa11c070302e0': [1.44, 4, 30],
  // living-wall
  'lfp-6346ed3f98f81d694c': [1.44, 12, 48],
  // lumiere
  'lfp-400a3741ec3d10f28a': [7.2, 6, 40],
  'lfp-3f27ca865aa4652daf': [2.88, 2, [[12, "Décor Bloom Gold"], [24, "Cream", "Milk"]]],
  'lfp-34753794861ed31776': [1.44, 2, 35],
  'lfp-cb870942f85e8b9d61': [1.44, 2, 35],
  'lfp-ed7a4d4155d7909bac': [1.53, 3, 32],
  'lfp-73df52f808be90bfcc': [1.62, 2, 45],
  // majestic
  'lfp-c7cfe097687dcead3e': [6.0, 10, 60],
  'lfp-45661f6c2dc19a7d62': [1.26, 14, 60],
  'lfp-0553d3a0c95411bef7': [1.44, 2, 35],
  'lfp-067a37e2e2823538ea': [1.44, 2, 35],
  'lfp-1917e7409ba7cacf18': [1.44, 2, 35],
  'lfp-614fec59256d017882': [1.44, 2, 35],
  'lfp-b7a7e6eb565229bd5e': [1.44, 2, 35],
  'lfp-6ebbbfd899bf42db98': [1.44, 4, 30],
  'lfp-24c60a9eb4258655c2': [0.72, 32, 72],
  'lfp-56918fb4c16b56ed23': [0.81, 144, 56],
  // marble-velvet
  'lfp-3eb2578dbeb8c1b932': [9.0, 10, [[49, "Amani White", "Florida Warm", "Saint Laurent"], [60, "Invisible"]]],
  'lfp-1415a341a49efa7eea': [1.44, 2, 35],
  'lfp-1b4b1d5da7c4df3ac4': [1.44, 2, 35],
  'lfp-8fb2331e044ff9b9c0': [1.44, 4, 30],
  'lfp-c5c7bdd3095215db06': [1.62, 2, 45],
  // marfil-creme
  'lfp-4b2add08245172d921': [1.44, 2, 28],
  // meco
  'lfp-62922c25707e1eff51': [6.0, 10, 48],
  'lfp-7688b77b0a39a1e803': [1.44, 8, 32],
  'lfp-ca86b7fee816658aa5': [1.44, 2, 35],
  'lfp-1e79499a317e570fd9': [1.44, 4, 30],
  // metal-wall
  'lfp-9976c634eff263fdf4': [1.35, 5, 60],
  // natural-resine
  'lfp-2ee3d4a1d70b34a097': [6.0, 10, 60],
  'lfp-02292153489f703453': [2.88, 2, 24],
  'lfp-30f866c72f2b40d937': [1.44, 2, 35],
  'lfp-a1408cf93d6d587ffc': [1.44, 2, 35],
  'lfp-d011df0c79a09f2726': [1.44, 4, 30],
  'lfp-220b06e444c064ef17': [1.62, 2, 45],
  // natural-terre
  'lfp-98204a13ed22da5d02': [2.88, 2, 24],
  'lfp-2fbdb0370f90884c21': [1.44, 2, 35],
  'lfp-315c12bd361d1282bc': [1.44, 2, 35],
  'lfp-72b89220cc55a3d4fd': [1.44, 2, 35],
  'lfp-9a27f640580e77ba2f': [1.44, 2, 35],
  'lfp-d53b233f4a3511c3d5': [1.44, 2, 35],
  'lfp-f8b1dbe37ce3eb44bb': [1.44, 4, 30],
  'lfp-3c7ecd1fd163dd43f1': [1.62, 2, 45],
  // outside
  'lfp-de5374adebab24d0ea': [1.32, 7, 60],
  // oykos
  'lfp-e14f13cb30ab71c43f': [2.88, 2, 24],
  'lfp-3de4ef732498c87cbc': [1.44, 2, 35],
  'lfp-80742f27d33132cb72': [1.44, 2, 35],
  'lfp-89b5eacc0d4853a306': [1.44, 4, 30],
  'lfp-bcf9d13b68c100c85b': [1.44, 4, 30],
  'lfp-a541dd303703ae4f01': [1.62, 2, 45],
  'lfp-bdbf2509594e440b3e': [1.62, 2, 45],
  // oykos-fossil
  'lfp-22b05ec4a29faa4b89': [1.44, 4, 30],
  // paris
  'lfp-1e0b29621a209af07e': [6.15, 10, 60],
  'lfp-d2775e8ee9c0e391e2': [1.32, 7, 60],
  'lfp-e6f1fa9e30638ab25d': [1.51, 4, 30],
  // patagonia
  'lfp-38b1320d63a8d8c600': [1.32, 7, 60],
  // pietra-de-medici
  'lfp-461b1be224f1cbed7b': [1.26, 14, 60],
  'lfp-6e7c419bc7021a4f11': [1.44, 8, 32],
  'lfp-4dd27311ea81119db7': [1.44, 2, 35],
  'lfp-ffa0ddad2d9dbb2f41': [1.44, 4, 30],
  'lfp-085efcdec0ef1ce271': [1.62, 2, 45],
  'lfp-c72ab96dfe0f723551': [1.62, 2, 45],
  // polveri-vietresi
  'lfp-518701e4b4fb2a93c8': [6.05, 10, 60],
  'lfp-e3876e3a26a363c80f': [1.0, 20, 60],
  'lfp-8529871460353a18f2': [1.46, 4, 30],
  // polveri-vietresi-wall
  'lfp-391b1088e1b9d9ac57': [1.0, 20, 60],
  // prime-stone
  'lfp-701f4e3c713b57bc0a': [2.88, 2, 24],
  // resinart-wall
  'lfp-ce6b2d3fc36e40368f': [1.31, 7, 48],
  // rovere
  'lfp-bc5c24920c53a0414c': [6.0, 10, 60],
  'lfp-9467f8d485018b0ebf': [1.0, 11, 80],
  // royal
  'lfp-6cf8c61bb7888eea16': [1.44, 2, 28],
  'lfp-4d2939d3b182374515': [1.44, 4, 36],
  'lfp-abe4ed6be479019f26': [1.28, 2, 44],
  // saturn
  'lfp-1a9ce364b043a313fa': [6.0, 10, 48],
  'lfp-a569b209bbcaa381e0': [1.44, 8, 32],
  'lfp-0e3e46d7a0703b568e': [1.44, 2, 35],
  'lfp-ed435c742e52354b25': [1.44, 4, 30],
  // segesta
  'lfp-9e78421e943868b94b': [6.0, 10, 60],
  'lfp-f45efedf54c754ba17': [0.6, 60, 60],
  'lfp-a46e9adbde1dd995dd': [0.72, 12, 60],
  'lfp-48c08762229ef94151': [1.26, 14, 60],
  'lfp-73ca03dcf894bbea02': [1.44, 8, 32],
  'lfp-c83800ee45a76d31a3': [1.44, 2, 35],
  'lfp-a0ff446298246f7f26': [1.44, 4, 30],
  'lfp-b0cde6b36ca65f8e93': [1.62, 2, 45],
  // shabby-wall
  'lfp-aa0c4735f45eacc62e': [1.08, 9, 64],
  // shabby-wood
  'lfp-600e8e7c3a76ce6b22': [6.0, 10, 48],
  'lfp-5a6e87046543013a40': [1.0, 11, 72],
  // shapes
  'lfp-f0e10b05c54a20d308': [2.88, 2, 24],
  'lfp-4cb2f739c6867069fb': [1.62, 2, 45],
  'lfp-7b32c8a68a9c53c6ad': [1.62, 2, 45],
  // slate
  'lfp-77c365a765f74aa846': [6.0, 10, 48],
  'lfp-cb739afb6ad0d7ecc3': [9.0, 10, 60],
  'lfp-915b52b230bf28bc10': [1.44, 8, 32],
  'lfp-007231b9feb6e3ab26': [1.44, 2, 35],
  'lfp-fdca515d9d248a4e6a': [1.44, 4, 30],
  'lfp-e1ca7767ef066f10d1': [1.62, 2, 45],
  // statuario
  'lfp-7c3ac062e5d5ac8007': [1.44, 2, 30],
  'lfp-5768d414d746975641': [1.44, 4, 34],
  'lfp-4a33670ee00fdbd84b': [1.28, 2, 42],
  // steel-art
  'lfp-62a365c451c3ee78af': [9.0, 10, 60],
  'lfp-514fbf733a9ab90e30': [1.44, 2, 35],
  'lfp-725b207f93f18075e7': [1.62, 2, 45],
  // stone
  'lfp-777fa92311c5abd5e2': [6.0, 10, 48],
  'lfp-f521aa07d0f506cb1f': [1.44, 8, 32],
  'lfp-f1f3520cb57cbc1daa': [1.44, 4, 30],
  // supreme
  'lfp-3496b29ecfedc6580a': [6, 10, 60],
  'lfp-c410b4d44be458f865': [1.44, 2, 30],
  // suveya-reactive-3d-evo
  'lfp-3c5373ab202752336d': [6.0, 10, 48],
  'lfp-6048e78a67740857fb': [9.0, 10, 60],
  'lfp-aec3159e0f74b78664': [1.44, 8, 32],
  'lfp-65abb5a1da115d7ee5': [1.44, 2, 35],
  'lfp-cd52db10b34b3e44f1': [1.44, 4, 30],
  'lfp-a476684a00d363350d': [1.62, 2, 45],
  // tendance
  'lfp-3f83807392cb85e32b': [6.0, 10, 60],
  'lfp-b237ddcb9576555ded': [1.0, 11, [[72, "Grey"], [80, "Ivory", "Oak"]]],
  'lfp-d6d27e0f9ff7a3245b': [1.0, 11, [[72, "Grey"], [80, "Ivory", "Oak"]]],
  // thasos
  'lfp-ef0d793136e58484ed': [1.44, 2, 30],
  'lfp-1e1c9d6b1feeb74c63': [1.44, 4, 34],
  // touch
  'lfp-6ecdaefd02c40dd566': [6.0, 10, 48],
  'lfp-0a6e8d5d03ef1ef33b': [7.15, 10, 48],
  'lfp-a852440a81662de71f': [9.0, 10, 60],
  'lfp-30082a5c230784f2ec': [2.88, 2, 24],
  'lfp-04e86653ddbf63d313': [1.02, 4, 48],
  'lfp-f9a7022c6adf738112': [1.02, 4, 48],
  'lfp-14501784cd7ccbaebe': [1.44, 2, 35],
  'lfp-70380fd22efad2f02d': [1.44, 2, 35],
  'lfp-295960f91cb20b9e02': [1.53, 3, 32],
  'lfp-4da953dcf2b6f335d6': [1.62, 2, 45],
  // touch-evo
  'lfp-00936f10645fa9b620': [1.44, 2, 35],
  'lfp-17d87c025aab6485b1': [1.44, 2, 35],
  // walk-materials
  'lfp-b0fdec0daa85c0adf1': [7.2, 6, 40],
  'lfp-96089b57bbb3683f80': [6.0, 10, 48],
  'lfp-85402fc7ba06e884ae': [2.88, 2, 24],
  'lfp-4e48e6b26834f1a89b': [1.44, 2, 35],
  'lfp-c4a5f2484c15435cf6': [1.44, 2, [[35, "Mud"], [36, "Salt (12WM00003)", "Smoke"], [44, "Salt (12WM0003)"]]],
  'lfp-2daa0c6777b9e83966': [1.44, 4, 30],
  // wall-rock
  'lfp-24df319be2923d6f66': [1.45, 6, 40],
  // woodland
  'lfp-3b1226ec756b899712': [9.0, 10, [[25, "Cocco"], [48, "Mandorlo"], [49, "Bianco", "Ciliegio", "noce"]]],
  'lfp-5ab95d151fa20da77e': [1.215, 9, 48],
  // x-beton
  'lfp-ca42bd9a8fb5bd18cb': [6.1, 10, 60],
  'lfp-cff1da41b46d71fd8d': [9.0, 10, 60],
  'lfp-18f0df4001a9e919d4': [1.3, 7, 40],
  'lfp-a414899f6ec8494b12': [1.44, 2, 35],
  'lfp-99375b5e25f9553abc': [1.49, 4, 30],
  'lfp-41e38e4a8fec0dbc6e': [1.62, 2, 45],
  'lfp-bdeda08a43aadec100': [1.62, 2, 45],
  // x-metal
  'lfp-18fe6adab1fc1062d2': [6.0, 10, [[48, "Argento", "Ferro", "Palladio"], [60, "Bronzo"]]],
  'lfp-4a026029380600a6a9': [1.44, 8, 32],
  'lfp-5a661b1c3ab77d52d1': [1.44, 2, 35],
  'lfp-175cf373e27a135866': [1.44, 4, 30],
};

const clean = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const size = value => String(value).replaceAll('.', ',').replace(/[xX]/g,'×');
function rowsFor(pack, color) {
  const plinth = pack.kind === 'plinth';
  const unit = plinth ? 'ml' : 'm²';
  const m2Box = plinth ? pack.linearMetresPerBox : pack.areaPerBox;
  const format = (plinth ? 'Plinthe ' : '') + size(pack.format);
  const variant = pack.collectionSlug === 'calcarea' && pack.finish === '9 mm · R11' ? ' · Stone' :
    pack.collectionSlug === 'amazing' && pack.finish === '9 mm · R11' ? ' · Roccia' : '';
  const label = (plinth ? 'Plinthe ' : '') + (pack.label || pack.format).replace(pack.format, size(pack.format)).replaceAll('*','') + variant;
  const spec = pallets[pack.id];
  if (!spec || pack.confirmationRequired || spec[0] !== m2Box || spec[1] !== pack.piecesPerBox) {
    return [{format, label, unit}];
  }
  const choices = spec[2];
  if (typeof choices === 'number') return [{format, label, unit, m2Box, boxes:choices}];
  const wanted = clean(color);
  const matches = [];
  for (const [boxes, ...colors] of choices) {
    const kept = wanted ? colors.filter(c => clean(c.split(' (')[0]) === wanted) : colors;
    if (kept.length) matches.push({format, label:label+' · '+kept.join(' / '), unit, m2Box, boxes});
  }
  return matches.length ? matches : [{format, label, unit}];
}

// Keep each variant separate whenever the same format has multiple capacities.
export function palletRows(entries, {color='', reference=''}={}) {
  // A named relief (Roccia / Stone) selects its own finish, not the plain shade.
  const relief = clean(color).match(/struttura (roccia|stone)$/)?.[1];
  if (relief && entries.some(pack => pack.finish === '9 mm · R11')) {
    entries = entries.filter(pack => pack.finish === '9 mm · R11');
  }
  let rows = entries.flatMap(pack => rowsFor(pack, color));
  const sku = clean(reference);
  if (sku && /^[a-z0-9]+$/.test(sku)) {
    const exact = rows.filter(row => clean(row.label).includes('('+sku+')'));
    if (exact.length) rows = exact;
  }
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.format)) groups.set(row.format, []);
    groups.get(row.format).push(row);
  }
  return [...groups.values()].flatMap(list => {
    const first = list[0];
    const same = list.every(row => row.boxes === first.boxes && row.m2Box === first.m2Box);
    if (same && list.length > 1) return [{...first, label:first.format}];
    return list.map(row => {
      if (!row.boxes) return row;
      const carton = String(row.m2Box).replace('.', ',')+' '+row.unit+'/carton';
      const duplicate = list.some(other => other !== row && other.label === row.label);
      return duplicate ? {...row, label:row.label+' · '+carton} : row;
    });
  });
}

let catalog;
export async function collectionRows(slug) {
  catalog ||= fetch('assets/data/fenice-packaging.json?v=20261101-fenice-request3')
    .then(response => { if (!response.ok) throw Error(); return response.json(); })
    .catch(() => { catalog = null; return {entries:[]}; });
  const rows = (await catalog).entries.filter(pack => pack.collectionSlug === slug);
  return palletRows(rows.filter(pack => pack.kind === 'tile'))
    .concat(palletRows(rows.filter(pack => pack.kind === 'plinth')).filter(row => row.boxes));
}
