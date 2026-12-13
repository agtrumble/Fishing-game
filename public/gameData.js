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

  // Control: base white bar width fraction (0.28 = 28% of track)
  // Resilience: 0..1 reduces fish darting speed & jitter
  // Luck: multiplies rare/heavy roll odds
  // LureSpeed: reduces bite wait time
  // MaxKg: max fish weight the line can hold
  const RODS = [
    {
      id: 'driftwood',
      name: 'Flimsy Driftwood Rod',
      price: 0,
      control: 0.28,
      resilience: 0.12,
      luck: 1.0,
      lureSpeed: 1.0,
      maxKg: 18,
      color: '#8d6e63',
      tipColor: '#d7ccc8',
      desc: 'Washed up on the beach. Gets the job done for small shore fish.'
    },
    {
      id: 'bamboo',
      name: 'Bamboo Beach Rod',
      price: 120,
      control: 0.34,
      resilience: 0.24,
      luck: 1.25,
      lureSpeed: 1.15,
      maxKg: 45,
      color: '#d4b46a',
      tipColor: '#84cc16',
      desc: 'Lightweight and whippy. Wider control bar and handles medium reef fish.'
    },
    {
      id: 'fiberglass',
      name: 'Fiberglass Cast Rod',
      price: 450,
      control: 0.40,
      resilience: 0.38,
      luck: 1.6,
      lureSpeed: 1.35,
      maxKg: 125,
      color: '#0ea5e9',
      tipColor: '#e0f2fe',
      desc: 'Built for pier casting. Noticeably calmer fish movement and solid strength.'
    },
    {
      id: 'carbon',
      name: 'Carbon Pro Rod',
      price: 1250,
      control: 0.47,
      resilience: 0.52,
      luck: 2.0,
      lureSpeed: 1.55,
      maxKg: 300,
      color: '#334155',
      tipColor: '#f97316',
      desc: 'Sleek matte carbon shaft. Reels in feisty Tuna and Barracuda smoothly.'
    },
    {
      id: 'coral',
      name: 'Coral Reef Rod',
      price: 3600,
      control: 0.55,
      resilience: 0.66,
      luck: 2.6,
      lureSpeed: 1.85,
      maxKg: 750,
      color: '#fb7185',
      tipColor: '#fde047',
      desc: 'Infused with sunlit coral. Huge control bar and attracts Epic predators.'
    },
    {
      id: 'golden',
      name: 'Golden Tide Rod',
      price: 9500,
      control: 0.64,
      resilience: 0.80,
      luck: 3.4,
      lureSpeed: 2.15,
      maxKg: 1800,
      color: '#eab308',
      tipColor: '#ffffff',
      desc: 'Forged from sunken doubloons. Tames Legendary giants with ease.'
    },
    {
      id: 'trident',
      name: "Poseidon's Trident Rod",
      price: 25000,
      control: 0.74,
      resilience: 0.91,
      luck: 4.8,
      lureSpeed: 2.60,
      maxKg: 5000,
      color: '#06b6d4',
      tipColor: '#facc15',
      desc: 'Mythic sea-king relic. Massive bar, ultra-calm fish, 5,000 kg capacity.'
    }
  ];

  const FISH_INDEX = [
    {
      id: 'sardine',
      name: 'Silver Sardine',
      rarity: 'Common',
      minKg: 0.2,
      maxKg: 1.4,
      pricePerKg: 14,
      difficulty: 0.22,
      zone: 'shore',
      color: '#cbd5e1',
      accent: '#64748b',
      desc: 'Tiny shimmering schooling fish darting near the warm sandy surf.'
    },
    {
      id: 'clownfish',
      name: 'Sunny Clownfish',
      rarity: 'Common',
      minKg: 0.3,
      maxKg: 1.8,
      pricePerKg: 18,
      difficulty: 0.26,
      zone: 'shore',
      color: '#fb923c',
      accent: '#ffffff',
      desc: 'Bright orange reef dweller that loves shallow turquoise tides.'
    },
    {
      id: 'sand_dab',
      name: 'Beach Flounder',
      rarity: 'Common',
      minKg: 0.8,
      maxKg: 4.2,
      pricePerKg: 11,
      difficulty: 0.24,
      zone: 'shore',
      color: '#d6b48c',
      accent: '#785a3c',
      desc: 'Flat sandy camouflaged fish hiding right along the shoreline.'
    },
    {
      id: 'mackerel',
      name: 'Atlantic Mackerel',
      rarity: 'Common',
      minKg: 1.0,
      maxKg: 5.5,
      pricePerKg: 12,
      difficulty: 0.30,
      zone: 'any',
      color: '#60a5fa',
      accent: '#1e3a8a',
      desc: 'Fast striped swimmer prized by every boardwalk angler.'
    },
    {
      id: 'puffer',
      name: 'Spiky Pufferfish',
      rarity: 'Uncommon',
      minKg: 1.2,
      maxKg: 6.8,
      pricePerKg: 22,
      difficulty: 0.36,
      zone: 'shore',
      color: '#fde047',
      accent: '#a16207',
      desc: 'Puffs into a round spiky balloon the moment you hook it!'
    },
    {
      id: 'red_snapper',
      name: 'Red Snapper',
      rarity: 'Uncommon',
      minKg: 2.0,
      maxKg: 12.5,
      pricePerKg: 20,
      difficulty: 0.38,
      zone: 'any',
      color: '#f87171',
      accent: '#b91c1c',
      desc: 'Vibrant crimson fighter popular at the beachside fish market.'
    },
    {
      id: 'sea_bass',
      name: 'Striped Sea Bass',
      rarity: 'Uncommon',
      minKg: 3.5,
      maxKg: 18.0,
      pricePerKg: 18,
      difficulty: 0.42,
      zone: 'pier',
      color: '#94a3b8',
      accent: '#334155',
      desc: 'Lurks beneath the wooden pier pilings waiting for stray bait.'
    },
    {
      id: 'parrotfish',
      name: 'Rainbow Parrotfish',
      rarity: 'Uncommon',
      minKg: 2.2,
      maxKg: 14.0,
      pricePerKg: 24,
      difficulty: 0.40,
      zone: 'shore',
      color: '#2dd4bf',
      accent: '#f472b6',
      desc: 'Dazzling tropical reef fish with bright turquoise and pink scales.'
    },
    {
      id: 'barracuda',
      name: 'Great Barracuda',
      rarity: 'Rare',
      minKg: 8.0,
      maxKg: 38.0,
      pricePerKg: 28,
      difficulty: 0.54,
      zone: 'pier',
      color: '#cbd5e1',
      accent: '#0f172a',
      desc: 'Torpedo-shaped ambush predator with lightning bursts on the line.'
    },
    {
      id: 'mahi',
      name: 'Golden Mahi-Mahi',
      rarity: 'Rare',
      minKg: 10.0,
      maxKg: 44.0,
      pricePerKg: 30,
      difficulty: 0.56,
      zone: 'deep',
      color: '#facc15',
      accent: '#22c55e',
      desc: 'Electric yellow-green dolphin-fish that leaps through sunlit waves.'
    },
    {
      id: 'lionfish',
      name: 'Crimson Lionfish',
      rarity: 'Rare',
      minKg: 4.0,
      maxKg: 16.0,
      pricePerKg: 45,
      difficulty: 0.52,
      zone: 'pier',
      color: '#ef4444',
      accent: '#fef2f2',
      desc: 'Feathery venomous fins make this rare catch worth top dollar.'
    },
    {
      id: 'lobster',
      name: 'Royal Blue Lobster',
      rarity: 'Rare',
      minKg: 3.0,
      maxKg: 14.5,
      pricePerKg: 58,
      difficulty: 0.50,
      zone: 'shore',
      color: '#2563eb',
      accent: '#93c5fd',
      desc: 'One-in-a-million sapphire crustacean clinging to coastal rocks.'
    },
    {
      id: 'tuna',
      name: 'Bluefin Tuna',
      rarity: 'Epic',
      minKg: 45.0,
      maxKg: 240.0,
      pricePerKg: 24,
      difficulty: 0.66,
      zone: 'deep',
      color: '#1d4ed8',
      accent: '#e2e8f0',
      desc: 'Massive ocean powerhouse that tests every ounce of your rod control.'
    },
    {
      id: 'swordfish',
      name: 'Atlantic Swordfish',
      rarity: 'Epic',
      minKg: 55.0,
      maxKg: 290.0,
      pricePerKg: 26,
      difficulty: 0.70,
      zone: 'deep',
      color: '#475569',
      accent: '#38bdf8',
      desc: 'Armed with a sleek bill and fierce side-to-side dashes.'
    },
    {
      id: 'manta',
      name: 'Giant Manta Ray',
      rarity: 'Epic',
      minKg: 80.0,
      maxKg: 420.0,
      pricePerKg: 22,
      difficulty: 0.64,
      zone: 'deep',
      color: '#1e293b',
      accent: '#f8fafc',
      desc: 'Graceful winged giant gliding silently beyond the outer sandbar.'
    },
    {
      id: 'hammerhead',
      name: 'Hammerhead Shark',
      rarity: 'Legendary',
      minKg: 140.0,
      maxKg: 680.0,
      pricePerKg: 28,
      difficulty: 0.78,
      zone: 'deep',
      color: '#64748b',
      accent: '#cbd5e1',
      desc: 'Iconic apex hunter prowling off the end of the long fishing pier.'
    },
    {
      id: 'oarfish',
      name: 'Imperial Oarfish',
      rarity: 'Legendary',
      minKg: 110.0,
      maxKg: 520.0,
      pricePerKg: 35,
      difficulty: 0.76,
      zone: 'pier',
      color: '#e2e8f0',
      accent: '#ef4444',
      desc: 'Ribbon-like silver serpent with a flaming red crest.'
    },
    {
      id: 'great_white',
      name: 'Great White Shark',
      rarity: 'Legendary',
      minKg: 320.0,
      maxKg: 1250.0,
      pricePerKg: 25,
      difficulty: 0.84,
      zone: 'deep',
      color: '#475569',
      accent: '#ffffff',
      desc: 'Legendary titan of the deep. Hang onto your rod!'
    },
    {
      id: 'whale_shark',
      name: 'Starlight Whale Shark',
      rarity: 'Mythic',
      minKg: 950.0,
      maxKg: 3400.0,
      pricePerKg: 24,
      difficulty: 0.90,
      zone: 'deep',
      color: '#0f172a',
      accent: '#38bdf8',
      desc: 'Gentle spotted colossus—the ultimate bragging right on the kg board!'
    },
    {
      id: 'leviathan',
      name: 'Golden Leviathan Koi',
      rarity: 'Mythic',
      minKg: 600.0,
      maxKg: 2400.0,
      pricePerKg: 36,
      difficulty: 0.93,
      zone: 'deep',
      color: '#fbbf24',
      accent: '#fb7185',
      desc: 'Radiant mythical sea dragon whispered about in beachside legends.'
    }
  ];

  const RARITY_BASE_CHANCE = {
    Common: 52,
    Uncommon: 26,
    Rare: 13,
    Epic: 6,
    Legendary: 2.4,
    Mythic: 0.6
  };

  function getRodById(id) {
    return RODS.find((r) => r.id === id) || RODS[0];
  }

  function getFishById(id) {
    return FISH_INDEX.find((f) => f.id === id) || FISH_INDEX[0];
  }

  function calculateFishValue(fish, kg) {
    return Math.max(5, Math.round(fish.pricePerKg * kg));
  }

  function rollCatch(rodId, zone) {
    const rod = getRodById(rodId);
    const luck = rod.luck || 1.0;

    // Filter eligible fish by zone ('any' matches everything; 'deep' includes pier/shore fallback)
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
      // Slight soft penalty if fish minimum kg already far exceeds rod maxKg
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

    // Skewed weight roll: higher luck nudges towards larger kg
    const u = Math.random();
    const skewed = Math.pow(u, Math.max(0.55, 1.35 - (luck - 1) * 0.14));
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
    RODS,
    FISH_INDEX,
    getRodById,
    getFishById,
    calculateFishValue,
    rollCatch
  };
});
