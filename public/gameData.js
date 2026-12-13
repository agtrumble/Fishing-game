(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GameData = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const RARITIES = {
    Common:    { color: '#94a3b8', bg: 'rgba(148,163,184,0.18)', order: 1, weightMult: 1.0 },
    Uncommon:  { color: '#4ade80', bg: 'rgba(74,222,128,0.18)',  order: 2, weightMult: 1.05 },
    Rare:      { color: '#38bdf8', bg: 'rgba(56,189,248,0.18)',  order: 3, weightMult: 1.15 },
    Epic:      { color: '#c084fc', bg: 'rgba(192,132,252,0.20)', order: 4, weightMult: 1.25 },
    Legendary: { color: '#fbbf24', bg: 'rgba(251,191,36,0.22)',  order: 5, weightMult: 1.40 },
    Mythic:    { color: '#fb7185', bg: 'rgba(251,113,133,0.24)', order: 6, weightMult: 1.65 }
  };

  const QUICK_CHATS = [
    'Hi',
    'I gtg',
    'brb',
    'bye',
    'wsg',
    'yo',
    'nice catch',
    'over here!',
    'follow me!'
  ];

  const HATS = [
    { id: 'bucket', name: 'Classic Bucket Hat', price: 0, desc: 'Reliable canvas sun hat.' },
    { id: 'straw', name: 'Straw Sun Hat', price: 45, desc: 'Wide woven brim for sunny beaches.' },
    { id: 'cap', name: 'Angler Baseball Cap', price: 85, desc: 'Sporty visor cap for pier pros.' },
    { id: 'shark_hat', name: 'Shark Fin Hat', price: 240, desc: 'Chomp-style dorsal fin headpiece!' },
    { id: 'wizard', name: 'Sea Wizard Hat', price: 580, desc: 'Tall starry point hat for ocean magic.' },
    { id: 'viking', name: 'Viking Helm', price: 1100, desc: 'Horned coastal raider helmet.' },
    { id: 'halo', name: 'Golden Tide Halo', price: 2800, desc: 'Floating golden ring above your head!' }
  ];

  const ACCESSORIES = [
    { id: 'none', name: 'No Accessory', price: 0, desc: 'Just your tackle backpack.' },
    { id: 'sunglasses', name: 'Cool Sunglasses', price: 55, desc: 'Block the beach glare in style.' },
    { id: 'lifevest', name: 'Orange Life Vest', price: 130, desc: 'Safety first when jumping off the pier!' },
    { id: 'cape', name: 'Ocean Explorer Cape', price: 420, desc: 'Flowing coastal cape on your back.' },
    { id: 'wings', name: 'Seagull Wings', price: 1450, desc: 'Stylized feathered wings on your back.' },
    { id: 'aura_ring', name: 'Sparkle Floaties', price: 3200, desc: 'Glowing cyan buoy rings around you!' }
  ];

  const OUTFITS = [
    {
      id: 'beach_starter',
      name: 'Sunset Beach Hoodie',
      price: 0,
      shirtColor: '#f59e0b',
      hatColor: '#fde047',
      pantsColor: '#1e3a8a',
      desc: 'Classic sunny boardwalk fisherman fit.'
    },
    {
      id: 'lifeguard',
      name: 'Baywatch Lifeguard',
      price: 45,
      shirtColor: '#ef4444',
      hatColor: '#ffffff',
      pantsColor: '#b91c1c',
      desc: 'Bright rescue red so everyone spots you on the pier.'
    },
    {
      id: 'surfer_neon',
      name: 'Neon Wave Surfer',
      price: 110,
      shirtColor: '#06b6d4',
      hatColor: '#4ade80',
      pantsColor: '#0f172a',
      desc: 'Electric cyan and lime coastal drip.'
    },
    {
      id: 'captain',
      name: 'Harbor Captain',
      price: 260,
      shirtColor: '#1e3a8a',
      hatColor: '#f8fafc',
      pantsColor: '#334155',
      desc: 'Crisp navy blazer and white skipper colors.'
    },
    {
      id: 'tropical',
      name: 'Tropical Flamingo',
      price: 600,
      shirtColor: '#ec4899',
      hatColor: '#fbbf24',
      pantsColor: '#0d9488',
      desc: 'Vibrant island colors made for catching rare Mahi-Mahi.'
    },
    {
      id: 'abyss_diver',
      name: 'Deep Sea Diver',
      price: 1350,
      shirtColor: '#0f172a',
      hatColor: '#38bdf8',
      pantsColor: '#1e293b',
      desc: 'Sleek midnight suit with glowing aqua accents.'
    },
    {
      id: 'golden_angler',
      name: 'Golden Angler',
      price: 3500,
      shirtColor: '#eab308',
      hatColor: '#fef08a',
      pantsColor: '#78350f',
      desc: 'Solid gold prestige gear for true beach legends.'
    }
  ];

  const OWNER_TEXTURES = [
    { id: 'none', name: 'Base Solid Colors' },
    { id: 'galaxy', name: '🌌 Cosmic Galaxy' },
    { id: 'rainbow', name: '🌈 Prism Rainbow' },
    { id: 'lava', name: '🌋 Molten Magma' },
    { id: 'cyber', name: '⚡ Neon Cyber Grid' }
  ];

  const RODS = [
    {
      id: 'driftwood',
      name: 'Flimsy Driftwood Rod',
      price: 0,
      control: 0.28,
      resilience: 0.12,
      luck: 1.0,
      lureSpeed: 1.0,
      maxKg: 12,
      color: '#8d6e63',
      tipColor: '#d7ccc8',
      desc: 'Washed up on the beach. Great for catching small shore fish.'
    },
    {
      id: 'bamboo',
      name: 'Bamboo Beach Rod',
      price: 95,
      control: 0.34,
      resilience: 0.24,
      luck: 1.25,
      lureSpeed: 1.15,
      maxKg: 32,
      color: '#d4b46a',
      tipColor: '#84cc16',
      desc: 'Lightweight and whippy. Taller control bar and handles medium reef fish.'
    },
    {
      id: 'fiberglass',
      name: 'Fiberglass Cast Rod',
      price: 320,
      control: 0.40,
      resilience: 0.38,
      luck: 1.6,
      lureSpeed: 1.35,
      maxKg: 90,
      color: '#0ea5e9',
      tipColor: '#e0f2fe',
      desc: 'Built for pier casting. Noticeably calmer fish movement and solid strength.'
    },
    {
      id: 'carbon',
      name: 'Carbon Pro Rod',
      price: 900,
      control: 0.47,
      resilience: 0.52,
      luck: 2.0,
      lureSpeed: 1.55,
      maxKg: 240,
      color: '#334155',
      tipColor: '#f97316',
      desc: 'Sleek matte carbon shaft. Reels in feisty Tuna and Barracuda smoothly.'
    },
    {
      id: 'coral',
      name: 'Coral Reef Rod',
      price: 2600,
      control: 0.55,
      resilience: 0.66,
      luck: 2.6,
      lureSpeed: 1.85,
      maxKg: 650,
      color: '#fb7185',
      tipColor: '#fde047',
      desc: 'Infused with sunlit coral. Huge control bar and attracts Epic predators.'
    },
    {
      id: 'golden',
      name: 'Golden Tide Rod',
      price: 7500,
      control: 0.64,
      resilience: 0.80,
      luck: 3.4,
      lureSpeed: 2.15,
      maxKg: 1700,
      color: '#eab308',
      tipColor: '#ffffff',
      desc: 'Forged from sunken doubloons. Tames Legendary giants with ease.'
    },
    {
      id: 'trident',
      name: "Poseidon's Trident Rod",
      price: 20000,
      control: 0.74,
      resilience: 0.91,
      luck: 4.8,
      lureSpeed: 2.60,
      maxKg: 5000,
      color: '#06b6d4',
      tipColor: '#facc15',
      desc: 'Mythic sea-king relic. Massive bar, ultra-calm fish, 5,000 kg capacity.'
    },
    {
      id: 'owner_rod',
      name: 'Astral Sovereign Rod',
      price: 0,
      ownerOnly: true,
      control: 0.90,
      resilience: 0.98,
      luck: 9.5,
      lureSpeed: 3.6,
      maxKg: 25000,
      color: '#a855f7',
      tipColor: '#fde047',
      desc: 'Unmatched control, luck, and 25,000 kg strength.'
    }
  ];

  const FISH_INDEX = [
    { id: 'sardine', name: 'Silver Sardine', rarity: 'Common', minKg: 0.2, maxKg: 1.2, pricePerKg: 5, difficulty: 0.22, zone: 'shore', color: '#cbd5e1', accent: '#64748b', desc: 'Tiny shimmering schooling fish darting near the warm sandy surf.' },
    { id: 'clownfish', name: 'Sunny Clownfish', rarity: 'Common', minKg: 0.3, maxKg: 1.6, pricePerKg: 6, difficulty: 0.26, zone: 'shore', color: '#fb923c', accent: '#ffffff', desc: 'Bright orange reef dweller that loves shallow turquoise tides.' },
    { id: 'sand_dab', name: 'Beach Flounder', rarity: 'Common', minKg: 0.7, maxKg: 3.6, pricePerKg: 3.5, difficulty: 0.24, zone: 'shore', color: '#d6b48c', accent: '#785a3c', desc: 'Flat sandy camouflaged fish hiding right along the shoreline.' },
    { id: 'mackerel', name: 'Atlantic Mackerel', rarity: 'Common', minKg: 0.9, maxKg: 4.8, pricePerKg: 3.8, difficulty: 0.30, zone: 'any', color: '#60a5fa', accent: '#1e3a8a', desc: 'Fast striped swimmer prized by every boardwalk angler.' },
    { id: 'puffer', name: 'Spiky Pufferfish', rarity: 'Uncommon', minKg: 1.0, maxKg: 5.5, pricePerKg: 6.5, difficulty: 0.36, zone: 'shore', color: '#fde047', accent: '#a16207', desc: 'Puffs into a round spiky balloon the moment you hook it!' },
    { id: 'red_snapper', name: 'Red Snapper', rarity: 'Uncommon', minKg: 1.8, maxKg: 10.0, pricePerKg: 5.5, difficulty: 0.38, zone: 'any', color: '#f87171', accent: '#b91c1c', desc: 'Vibrant crimson fighter popular at the beachside fish market.' },
    { id: 'sea_bass', name: 'Striped Sea Bass', rarity: 'Uncommon', minKg: 3.0, maxKg: 15.0, pricePerKg: 5.0, difficulty: 0.42, zone: 'pier', color: '#94a3b8', accent: '#334155', desc: 'Lurks beneath the wooden pier pilings waiting for stray bait.' },
    { id: 'parrotfish', name: 'Rainbow Parrotfish', rarity: 'Uncommon', minKg: 2.0, maxKg: 11.5, pricePerKg: 6.8, difficulty: 0.40, zone: 'shore', color: '#2dd4bf', accent: '#f472b6', desc: 'Dazzling tropical reef fish with bright turquoise and pink scales.' },
    { id: 'barracuda', name: 'Great Barracuda', rarity: 'Rare', minKg: 7.0, maxKg: 34.0, pricePerKg: 7.5, difficulty: 0.54, zone: 'pier', color: '#cbd5e1', accent: '#0f172a', desc: 'Torpedo-shaped ambush predator with lightning bursts on the line.' },
    { id: 'mahi', name: 'Golden Mahi-Mahi', rarity: 'Rare', minKg: 9.0, maxKg: 40.0, pricePerKg: 8.0, difficulty: 0.56, zone: 'deep', color: '#facc15', accent: '#22c55e', desc: 'Electric yellow-green dolphin-fish that leaps through sunlit waves.' },
    { id: 'lionfish', name: 'Crimson Lionfish', rarity: 'Rare', minKg: 3.5, maxKg: 14.0, pricePerKg: 13.5, difficulty: 0.52, zone: 'pier', color: '#ef4444', accent: '#fef2f2', desc: 'Feathery venomous fins make this rare catch worth top dollar.' },
    { id: 'lobster', name: 'Royal Blue Lobster', rarity: 'Rare', minKg: 2.5, maxKg: 12.0, pricePerKg: 17.0, difficulty: 0.50, zone: 'shore', color: '#2563eb', accent: '#93c5fd', desc: 'One-in-a-million sapphire crustacean clinging to coastal rocks.' },
    { id: 'tuna', name: 'Bluefin Tuna', rarity: 'Epic', minKg: 40.0, maxKg: 220.0, pricePerKg: 6.5, difficulty: 0.66, zone: 'deep', color: '#1d4ed8', accent: '#e2e8f0', desc: 'Massive ocean powerhouse that tests every ounce of your rod control.' },
    { id: 'swordfish', name: 'Atlantic Swordfish', rarity: 'Epic', minKg: 50.0, maxKg: 270.0, pricePerKg: 7.2, difficulty: 0.70, zone: 'deep', color: '#475569', accent: '#38bdf8', desc: 'Armed with a sleek bill and fierce up-and-down dashes.' },
    { id: 'manta', name: 'Giant Manta Ray', rarity: 'Epic', minKg: 75.0, maxKg: 400.0, pricePerKg: 6.2, difficulty: 0.64, zone: 'deep', color: '#1e293b', accent: '#f8fafc', desc: 'Graceful winged giant gliding silently beyond the outer sandbar.' },
    { id: 'hammerhead', name: 'Hammerhead Shark', rarity: 'Legendary', minKg: 130.0, maxKg: 650.0, pricePerKg: 8.5, difficulty: 0.78, zone: 'deep', color: '#64748b', accent: '#cbd5e1', desc: 'Iconic apex hunter prowling off the end of the long fishing pier.' },
    { id: 'oarfish', name: 'Imperial Oarfish', rarity: 'Legendary', minKg: 100.0, maxKg: 490.0, pricePerKg: 10.5, difficulty: 0.76, zone: 'pier', color: '#e2e8f0', accent: '#ef4444', desc: 'Ribbon-like silver serpent with a flaming red crest.' },
    { id: 'great_white', name: 'Great White Shark', rarity: 'Legendary', minKg: 300.0, maxKg: 1200.0, pricePerKg: 8.0, difficulty: 0.84, zone: 'deep', color: '#475569', accent: '#ffffff', desc: 'Legendary titan of the deep. Hang onto your rod!' },
    { id: 'whale_shark', name: 'Starlight Whale Shark', rarity: 'Mythic', minKg: 900.0, maxKg: 3400.0, pricePerKg: 8.5, difficulty: 0.90, zone: 'deep', color: '#0f172a', accent: '#38bdf8', desc: 'Gentle spotted colossus—the ultimate bragging right on the kg board!' },
    { id: 'leviathan', name: 'Golden Leviathan Koi', rarity: 'Mythic', minKg: 580.0, maxKg: 2300.0, pricePerKg: 12.5, difficulty: 0.93, zone: 'deep', color: '#fbbf24', accent: '#fb7185', desc: 'Radiant mythical sea dragon whispered about in beachside legends.' }
  ];

  const RARITY_BASE_CHANCE = {
    Common: 56,
    Uncommon: 25,
    Rare: 11.5,
    Epic: 5.0,
    Legendary: 2.0,
    Mythic: 0.5
  };

  function getRodById(id) {
    return RODS.find((r) => r.id === id) || RODS[0];
  }

  function getFishById(id) {
    return FISH_INDEX.find((f) => f.id === id) || FISH_INDEX[0];
  }

  function getOutfitById(id) {
    return OUTFITS.find((o) => o.id === id) || OUTFITS[0];
  }

  function getHatById(id) {
    return HATS.find((h) => h.id === id) || HATS[0];
  }

  function getAccessoryById(id) {
    return ACCESSORIES.find((a) => a.id === id) || ACCESSORIES[0];
  }

  function calculateFishValue(fish, kg) {
    return Math.max(3, Math.round(fish.pricePerKg * kg));
  }

  // Reeling difficulty scales directly with the fish's actual weight in kg!
  function getWeightDifficulty(kg) {
    // 0.3 kg -> ~0.18 | 5 kg -> ~0.36 | 30 kg -> ~0.55 | 200 kg -> ~0.76 | 1500+ kg -> ~0.98
    const scaled = 0.14 + Math.log10(Math.max(0.2, kg) + 1) * 0.255;
    return Math.max(0.16, Math.min(1.05, scaled));
  }

  function rollCatch(rodId, zone, bonusLuck = 1.0) {
    const rod = getRodById(rodId);
    const luck = Math.max(0.2, (rod.luck || 1.0) * bonusLuck);

    const pool = FISH_INDEX.filter((f) => {
      if (f.zone === 'any') return true;
      if (zone === 'deep') return f.zone === 'deep' || f.zone === 'pier' || f.zone === 'shore';
      if (zone === 'pier') return f.zone === 'pier' || f.zone === 'shore';
      return f.zone === 'shore';
    });

    const weighted = pool.map((f) => {
      const base = RARITY_BASE_CHANCE[f.rarity] || 10;
      const order = RARITIES[f.rarity].order;
      const luckBoost = order === 1 ? 1 / Math.pow(luck, 0.35) : Math.pow(luck, (order - 1) * 0.55);
      const tooHeavyPenalty = f.minKg > rod.maxKg * 1.15 ? 0.12 : 1.0;
      return {
        fish: f,
        weight: base * luckBoost * tooHeavyPenalty
      };
    });

    const total = weighted.reduce((acc, item) => acc + item.weight, 0);
    let r = Math.random() * total;
    let chosen = weighted[0].fish;
    for (const item of weighted) {
      r -= item.weight;
      if (r <= 0) {
        chosen = item.fish;
        break;
      }
    }

    const u = Math.random();
    const skewed = Math.pow(u, Math.max(0.55, 1.40 - (luck - 1) * 0.14));
    const rawKg = chosen.minKg + (chosen.maxKg - chosen.minKg) * skewed;
    const kg = Math.round(rawKg * 10) / 10;

    return {
      fish: chosen,
      kg,
      value: calculateFishValue(chosen, kg),
      overweight: kg > rod.maxKg
    };
  }

  return {
    RARITIES,
    QUICK_CHATS,
    HATS,
    ACCESSORIES,
    OUTFITS,
    OWNER_TEXTURES,
    RODS,
    FISH_INDEX,
    getRodById,
    getFishById,
    getOutfitById,
    getHatById,
    getAccessoryById,
    calculateFishValue,
    getWeightDifficulty,
    rollCatch
  };
});
