/**
 * AERIS Sky Homes — 33-Frame Seamless Ring Dataset
 * Picture k contains picture k+1 at half size in its exact centre.
 */

const QUALITY_BY_SIZE = {
  512: 72,
  1024: 80,
  2048: 78,
  4096: 74
};

export const CHAPTERS = [
  {
    id: 0,
    label: '01 \u00B7 The Tower',
    line1: 'Fall Into',
    line2: 'the Sky',
    startIndex: 0, // Picture 1
    endIndex: 16   // Picture 17
  },
  {
    id: 1,
    label: '02 \u00B7 The Hills',
    line1: 'Follow',
    line2: 'the Light',
    startIndex: 17, // Picture 18
    endIndex: 20    // Picture 21
  },
  {
    id: 2,
    label: '03 \u00B7 The Villa',
    line1: 'Every Door',
    line2: 'Stands Open',
    startIndex: 21, // Picture 22
    endIndex: 27    // Picture 28
  },
  {
    id: 3,
    label: '04 \u00B7 The Shore',
    line1: 'Arrive at',
    line2: 'the Water',
    startIndex: 28, // Picture 29
    endIndex: 32    // Picture 33
  }
];

export const PICTURES = [
  {
    num: 1,
    title: 'Open Water',
    line: 'The city on the horizon',
    height: 3,
    chapter: 0,
    water: { top: 0.59, halfWidth: 1.0, widening: 0.0 },
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103446_39e5a1bc-2fa3-48d5-aca2-a97e1a815f3c.c4e94cc146d2bd7587499732b90e3a48c6e6bf4eda81f4b94c1fbc11d1091133.png'
  },
  {
    num: 2,
    title: 'The Bay',
    line: 'Skyline at golden hour',
    height: 14,
    chapter: 0,
    water: { top: 0.675, halfWidth: 1.0, widening: 0.0 },
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103440_b28d0ac0-0910-4f65-b668-d4bead225635.ae3366e27f4bd0f5691e803b2db940b2de607c9ef66debcc00a132d3439c68eb.png'
  },
  {
    num: 3,
    title: 'The Waterfront',
    line: 'Riverside promenade',
    height: 46,
    chapter: 0,
    water: { top: 0.835, halfWidth: 1.0, widening: 0.0 },
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103431_99a9afa1-01cb-4840-aad7-826a42cbdca4.8d2575e36404ef67ab4c740df8fab43a4ab592e17fa60c5f0c61754a92151584.png'
  },
  {
    num: 4,
    title: 'AERIS Tower',
    line: '52 floors of sky homes',
    height: 150,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103423_26f27d31-ec6d-43d8-9693-74718fc3dc21.c0e8028a5e1a7932c7d5716afd6e325b214bf37e613ee9d7f902fdcbb1804e27.png'
  },
  {
    num: 5,
    title: 'The Crown',
    line: 'Rooftop terrace, level 52',
    height: 234,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103415_609887b7-dde0-4583-a14b-ba58b7be63c7.449711641320bf42bdb79b0f42f47568b22911a3dcf154028de8af86e34eb3ae.png'
  },
  {
    num: 6,
    title: 'Infinity Pool',
    line: 'Heated, 25 m, level 52',
    height: 212,
    chapter: 0,
    water: { top: 0.735, halfWidth: 0.24, widening: 1.05 },
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103409_1673393f-ca7b-43a8-9cc5-d94b67b36524.f72ce73207e157336b216f5620f437129ee5502d0bc4f8f82c28ac20f49ba471.png'
  },
  {
    num: 7,
    title: 'Pool Pavilion',
    line: 'Sliding glass front',
    height: 212,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_102504_9eb4d1f7-b5ce-4c86-b953-9b9d9f4c1b26.0bdd8a1a3b8a34791211c38c9187ba9813ba6709dd31009cb92053db315871e8.png'
  },
  {
    num: 8,
    title: 'Sky Lounge',
    line: 'Double-aspect living',
    height: 212,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103401_c60a4fd1-b56c-4e70-b4ec-8f8d10eb5e78.6ba8af55c6b59d1142294bddb1b26efc7ab3b08b08db4339f8a65038553bf88e.png'
  },
  {
    num: 9,
    title: 'Travertine Portal',
    line: 'Lounge to dining',
    height: 212,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103353_3d928954-7c51-4e5b-b69c-53a088732844.9291bd559803c3f14e9454d749180306ef620f1a8ecdb260d2c3c201a1647d3f.png'
  },
  {
    num: 10,
    title: 'Dining Room',
    line: 'A table for twelve',
    height: 212,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103346_2f9425fe-8f9f-4fcc-92c8-ff52e32a0fc5.b2d601c7813d50e33abe2983722ed2d3db7855a5495cd29c62c7b30975826580.png'
  },
  {
    num: 11,
    title: 'Bronze Doors',
    line: 'Dining to gallery',
    height: 212,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103341_d3c9bbae-afb7-4858-9d45-0d2966f5a494.77e889da7fa02ef020ce490799f7c168d77b41a7539742dfbf83355dbeee3329.png'
  },
  {
    num: 12,
    title: 'The Gallery',
    line: 'Art corridor',
    height: 212,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103334_00750ec4-99ed-4b5e-a538-550060a67502.041b258acf4a373dfbe53c5ac44a654dcd80383d29c7939abf345519b40901ad.png'
  },
  {
    num: 13,
    title: 'Library Door',
    line: 'Bronze-edged stone',
    height: 212,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103328_5a5f7ff9-f244-4e6d-9875-728ec5388c05.0cb20612a8c336cb197200088b1c3589f7fb6b522fa6355201a35a5516983d1f.png'
  },
  {
    num: 14,
    title: 'The Library',
    line: 'Walnut shelving',
    height: 212,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103321_c14b5a5c-82b6-48a0-89d6-7f84708e7e04.aa8d0acc27b9dae373c13c542bed30a5aaaa5b69332244d10208d0fc60c47c49.png'
  },
  {
    num: 15,
    title: 'Suite Door',
    line: 'Library to suite',
    height: 212,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103315_e3640c3e-4a2e-4e6f-8254-16efdc1ff463.8716d8af271b7f31ae7de1345b2a7df5c90defc08410746e44b3bab85ce1bab1.png'
  },
  {
    num: 16,
    title: 'Primary Suite',
    line: 'West-facing bedroom',
    height: 212,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103307_a41621af-980c-4180-9232-e2fd9e3119e0.ed3c1bda28948abd99586c0602520bb8ad8cb91ae00aa2bba1f0ee631ba086dd.png'
  },
  {
    num: 17,
    title: 'The Balcony',
    line: 'Open to the valley',
    height: 212,
    chapter: 0,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103302_3256e3b1-c800-4a6c-95ad-eacaedc5b44b.6156a6d7066f14ce859f11559ab80dda1ee8d3b7ddbda19f96d7a60076e9e765.png'
  },
  {
    num: 18,
    title: 'The Valley',
    line: 'Hills beyond the river',
    height: 204,
    chapter: 1,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103255_4a21f703-5572-4505-aaba-5ab6333c00d9.27ef53e9b4199e349b17d9325b049ee646599e1fd6fa536185a6e09107a7c32a.png'
  },
  {
    num: 19,
    title: 'The Hills',
    line: 'Vineyards and cypress',
    height: 168,
    chapter: 1,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103249_5386266d-8f7e-4c97-94fc-b062cefcfa59.8faffc69f496e4debdd710671edc619532e9d0ffcf0af30af5cb6d4527b1ad4f.png'
  },
  {
    num: 20,
    title: 'Hilltop Estate',
    line: 'Cypress-lined drive',
    height: 96,
    chapter: 1,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103243_ad090375-a654-4851-83b4-b26b90eb27a9.c20bc1fa80f64f1ad336ecccdf5310128a82e4bb437c0e94f17d511bcc4e274f.png'
  },
  {
    num: 21,
    title: 'Villa Aeris',
    line: 'Stone, oak and olive',
    height: 44,
    chapter: 1,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103236_99475e3a-d4ab-47ca-9945-f4b21aafe62e.065f0039bffc1ab74730bf462418842af5a34e2fbae61f527a125293107a4569.png'
  },
  {
    num: 22,
    title: 'Front Door',
    line: 'Oak, three metres tall',
    height: 42,
    chapter: 2,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103223_6002d5b4-d51c-450c-87c1-44d5090bc5d4.9bc66429a612d621eb0c41221100b8027d8db0231bfbf6056d632f6ca8e9207c.png'
  },
  {
    num: 23,
    title: 'Entrance Hall',
    line: 'Limestone and iron',
    height: 42,
    chapter: 2,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103216_3b404b5b-581b-417d-a05a-26545aa2f8bb.563cae22dc1bdb146848414e5136f84b815a9878b2091c7c6bc916b8740cb5e0.png'
  },
  {
    num: 24,
    title: 'Courtyard Door',
    line: 'Hall to courtyard',
    height: 42,
    chapter: 2,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103209_4170fd84-8e5c-47c9-b789-1f2d154d103a.f2e0f08b4230f4dbc7b8fc250295c9d88495baaddfd53a725369554cf5bc02b4.png'
  },
  {
    num: 25,
    title: 'The Courtyard',
    line: 'Reflecting pool',
    height: 42,
    chapter: 2,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103203_50a076f1-d8f7-40e4-ab36-0eb82f5fdbc9.116cbbde90a17ede5704100456896343237b0cda7696310feb04d9e04f9975c5.png'
  },
  {
    num: 26,
    title: 'The Loggia',
    line: 'Jasmine and lantern light',
    height: 42,
    chapter: 2,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103155_bc51a92b-9f5f-4af0-9fc6-84abfc30e1ca.24a7e1cea248c88bd56419b7619ce1db324349720799128b47a9a1898e0b1fa9.png'
  },
  {
    num: 27,
    title: 'Garden Salon',
    line: 'Vaulted plaster ceiling',
    height: 42,
    chapter: 2,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103149_9c415bc5-709e-42e1-9ad3-5266a1a14cc6.cec9755c9e7b73f9212092dbbc0716c591380b7ea6d1a1d7aed4cff9d0ad6225.png'
  },
  {
    num: 28,
    title: 'Garden Doors',
    line: 'Steel and glass',
    height: 42,
    chapter: 2,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103140_fce451c0-31d1-43c6-899f-b186b84224e3.b6b486a4dd3f5e09b0985d77506799e516b8871ada3a991c752678b0677158b7.png'
  },
  {
    num: 29,
    title: 'Terraced Garden',
    line: 'Steps down to the water',
    height: 30,
    chapter: 3,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103134_58cdac9d-4ee1-404d-9d77-da1eec44a0b5.cfa4454e6b5afeddc7d0ca0f7b2fd783ac703d8846c7531c5803181ab0788e46.png'
  },
  {
    num: 30,
    title: 'The Jetty',
    line: 'Lantern-lit timber',
    height: 4,
    chapter: 3,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103127_bb602cee-b9e9-4d89-9923-d93125f25a0b.75fd6e7123b61ba4f43dd4548837cf87a5461c4262b8e910d0c0fc5a32b55060.png'
  },
  {
    num: 31,
    title: 'Water Pavilion',
    line: 'Glass on the water',
    height: 3,
    chapter: 3,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103116_5b7a60c4-e3a1-4f13-82fc-37c5a6da17fd.afd28714cdcf654ce94fcc08e1f121975f0492bdcc64ee5e22f49a1d8c8ed594.png'
  },
  {
    num: 32,
    title: 'Pavilion Lounge',
    line: 'Timber and linen',
    height: 3,
    chapter: 3,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103107_57e9046f-b610-4bb7-9c04-b3913e47664c.b7fd69581b6795aa6e08d328111a4aa018e06a529704855abd447603fa5b6a41.png'
  },
  {
    num: 33,
    title: 'Sea Window',
    line: 'Open to the horizon',
    height: 3,
    chapter: 3,
    water: null,
    src: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261127_103100_88dafdaa-1c9d-4ecd-a103-c126598e53c1.64513799efced4d90c8377d5a497ba892f84b488a6851ee64127e6a07b6501ae.png'
  }
];

export const RING_COUNT = PICTURES.length;

export function wrapIndex(i) {
  return ((i % RING_COUNT) + RING_COUNT) % RING_COUNT;
}

export function getPictureUrl(index, size) {
  const pic = PICTURES[wrapIndex(index)];
  const q = QUALITY_BY_SIZE[size] || 74;
  return `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(pic.src)}&w=${size}&q=${q}`;
}

/**
 * Curated Signature Sky Homes & Estates for the Private Client Store ("Find Your Sky" / "Global Residences")
 */
export const RESIDENCES_CATALOG = [
  {
    id: 'aeris-crown-52',
    name: 'Penthouse 52 · The Crown',
    location: 'AERIS Tower, Levels 51–52',
    height: '234 m above sea level',
    specs: '840 sq m · 4 Suites · 25 m Heated Infinity Pool',
    price: '$28,500,000',
    targetT: 4.1,
    thumbIndex: 4
  },
  {
    id: 'aeris-sky-lounge',
    name: 'Sky Residence 48 · Double-Aspect',
    location: 'AERIS Tower, Level 48',
    height: '212 m above sea level',
    specs: '560 sq m · Walnut Library · Travertine Dining',
    price: '$16,800,000',
    targetT: 7.2,
    thumbIndex: 7
  },
  {
    id: 'villa-aeris-hilltop',
    name: 'Villa Aeris · Hilltop Estate',
    location: 'West Valley Ridge',
    height: '96 m above sea level',
    specs: '1,420 sq m · Private Vineyards · Reflecting Courtyard',
    price: '$34,000,000',
    targetT: 20.1,
    thumbIndex: 19
  },
  {
    id: 'water-pavilion-shore',
    name: 'The Sea Pavilion · Private Jetty',
    location: 'South Cove Shoreline',
    height: '3 m above sea level',
    specs: '410 sq m · Timber Over-Water Lounge · Private Berth',
    price: '$14,200,000',
    targetT: 30.2,
    thumbIndex: 30
  }
];
