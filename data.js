// Central trek data. Folder names contain spaces -> encoded for URLs.
// `theme` selects the trek-page treatment, all defined in trek.css:
//   journal  - printed field-journal on paper
//   verdant  - beige-green, with leaf vines that grow as you scroll
//   bloom    - a photograph of the trail as a fixed ground (a wide plate and a
//              tall one, swapped by media query), with the reading raised off
//              it on soft beige panels
//   nocturne - night sky with a drifting starfield
//   alpenglow - the trek's own hero photograph is the ground of the whole page,
//               sharp under the title and out of focus behind frosted panels;
//               needs its folder listed in GROUND_FROM_HERO, build-images.py
//
// `galleryStyle` picks how the photographs are presented:
//   frames    (default) a lead plate and a grid, each photo in its own frame
//   coverflow a 3D deck you push through, one print at a time
//   filmstrip a full-bleed cinematic strip that re-grades the backdrop
//
// In the `frames` style each entry carries a `frame`, chosen for that
// specific photograph, and may carry a `title` and `sub` to caption it:
//   mat      museum matting + inner hairline - formal, lets a strong frame breathe
//   arch     arched top - architectural, sacred, or a sky-opening composition
//   vignette soft feathered edge - mist, snowfall, haze
//   deckle   torn deckle-edge paper - handmade, botanical, textural subjects
//   film     35mm strip with sprockets - candid, first-person, documentary
// `coverflow` uses `title`/`sub` for the caption under the deck; `filmstrip`
// uses `title` (a newline breaks the headline), `meta`, and `accent` — the
// hue the whole backdrop grades to while that frame holds focus.
window.TREKS = [
  {
    slug: 'chopta-tungnath',
    theme: 'journal',
    galleryStyle: 'coverflow',
    name: 'Chopta Tungnath',
    folder: 'Chandrashila Tungnath',
    price: '₹4,999',
    duration: '3 Nights / 4 Days',
    route: 'Delhi to Delhi',
    altitude: '~3,680 m',
    grade: 'Easy',
    tagline: 'The world\'s highest Shiva temple, wrapped in meadow and mist.',
    gallery: [
      // the Tungnath shrine, prayer flags and cairns against the snow range
      { src: 'Screenshot 2026-06-14 230258.webp', frame: 'arch',
        title: 'The shrine on top', sub: 'Stone, ash and prayer flags, with the range behind' },
      { src: 'Screenshot 2026-06-14 230502.webp', frame: 'mat',
        title: 'Offerings on the ridge', sub: 'Ribbons tied against the wall of white' },
      // a bird riding the thermals over hazy forested ridges
      { src: 'Screenshot_20260614_230825_Photos.jpg.webp', frame: 'vignette',
        title: 'Riding the thermals', sub: 'Ridge after ridge, falling away into haze' },
      { src: 'Screenshot_20260614_231354_Photos.jpg.webp', frame: 'deckle',
        title: 'Cairns in the cloud', sub: 'Chandrashila once the light has gone' },
      { src: 'Screenshot_20260614_231800_Photos.jpg.webp', frame: 'film',
        title: 'The village wakes', sub: 'Slate and tin roofs under the snow line' }
    ],
    intro: 'If the Himalaya has a gentle door, this is it. Chopta is a rolling carpet of emerald meadow stitched with rhododendron, and above it floats Tungnath \u2014 the highest temple to Shiva on earth. A short, soulful climb to Chandrashila rewards you with a 360\u00b0 amphitheatre of giants: Nanda Devi, Trishul, Chaukhamba, all standing to attention at dawn.',
    sections: [
      { h: 'Why it stays with you', p: 'There is a particular kind of quiet at Chopta \u2014 the kind broken only by wind through pine and the distant clang of a temple bell. You walk slowly here, not because it is hard, but because everything asks you to look. Sunrise from Chandrashila is the kind of moment people chase their whole lives.' },
      { h: 'The journey', p: 'We set out from Delhi and wind up through Garhwal\u2019s river valleys to the meadows of Chopta. From our base, the trail to Tungnath and the Chandrashila summit unfolds in unhurried, photogenic stages \u2014 perfect for first-time trekkers and seasoned wanderers alike.' },
      { h: 'Best for', p: 'First Himalayan trek, weekend escapes, photographers chasing golden light, and anyone who wants a big mountain payoff without a punishing climb.' }
    ]
  },
  {
    slug: 'buran-ghati',
    theme: 'verdant',
    name: 'Buran Ghati',
    folder: 'Buran ghati',
    price: '₹16,000',
    duration: '6 Nights / 7 Days',
    route: 'Shimla to Shimla',
    altitude: '~4,575 m',
    grade: 'Moderate \u2013 Difficult',
    tagline: 'A dramatic pass crossing that ends in a 400-metre snow rappel.',
    gallery: [
      // chai in hand, meadow underfoot, the wall of peaks beyond
      { src: 'IMG_5135.webp', frame: 'film' },
      { src: 'IMG_5570.webp', frame: 'mat' },
      { src: 'IMG_5715_Original_SnapseedCopy.webp', frame: 'deckle' },
      { src: 'IMG_5924_Original_SnapseedCopy_SnapseedCopy.webp', frame: 'arch' }
    ],
    intro: 'Buran Ghati is a trek of contrasts and crescendos. It begins in the apple-scented village of Janglik, drifts through cathedral forests and the dreamy Dayara meadows, then climbs to the glacial mirror of Chandranahan. The finale is pure adrenaline: a steep, rope-assisted descent down the icy wall of the Buran Pass itself.',
    sections: [
      { h: 'Why it stays with you', p: 'Few treks hand you so much variety in a single week \u2014 oak forests, high-alpine lakes, a glacial source, and a pass crossing that genuinely tests your nerve. Standing at the lip of the pass before the rappel, with valleys falling away on both sides, is unforgettable.' },
      { h: 'The journey', p: 'From Shimla we drive deep into the Pabbar valley. Over the days the landscape escalates \u2014 meadow to moraine to snow \u2014 culminating in the Buran Pass at around 4,575 m and the thrilling snow rappel on the far side before we descend toward Barua.' },
      { h: 'Best for', p: 'Trekkers with some prior high-altitude experience who want adventure with an edge \u2014 and a story that no one back home will quite believe.' }
    ]
  },
  {
    slug: 'roopkund',
    theme: 'bloom',
    name: 'Roopkund',
    folder: 'Roopkund trek',
    price: '₹16,000',
    duration: '7 Nights / 8 Days',
    route: 'Rishikesh to Rishikesh',
    altitude: '~5,029 m',
    grade: 'Difficult',
    tagline: 'The mysterious skeleton lake beneath Trishul and Nanda Ghunti.',
    gallery: [
      { src: 'FullSizeRender.webp', frame: 'vignette' },
      // the lake itself - documentary, so nothing decorative around it
      { src: 'IMG_9906.webp', frame: 'mat' },
      // Brahma Kamal in bloom; a pressed-herbarium edge suits it
      { src: 'IMG_9993.webp', frame: 'deckle' }
    ],
    intro: 'High in the cradle of Trishul lies a small glacial tarn that has puzzled the world for decades \u2014 Roopkund, the Skeleton Lake, scattered with ancient human bones. Getting there is one of the most rewarding climbs in the Indian Himalaya: through the legendary meadows of Ali and Bedni Bugyal, ever upward to a frozen, history-haunted basin above 5,000 m.',
    sections: [
      { h: 'Why it stays with you', p: 'The Ali and Bedni Bugyal meadows are among the most beautiful grasslands on the planet \u2014 endless, rolling, ringed by snow peaks. Beyond them, the air thins and the trail steepens toward the eerie, beautiful lake. It is part pilgrimage, part expedition, part myth.' },
      { h: 'The journey', p: 'Beginning at Rishikesh, we trek through Lohajung, the twin bugyals, and up the demanding climb to Roopkund itself, with the option to stand at Junargali ridge. Every day earns its altitude, and the summit push is a genuine high-mountain morning.' },
      { h: 'Best for', p: 'Fit, experienced trekkers craving a true Himalayan summit experience with a generous dose of legend and some of the finest meadow walking anywhere.' }
    ]
  },
  {
    slug: 'kuari-pass',
    theme: 'nocturne',
    galleryStyle: 'filmstrip',
    name: 'Kuari Pass',
    folder: 'Kuari pass trek',
    price: '₹7,500',
    duration: '4 Nights / 5 Days',
    route: 'Rishikesh to Rishikesh',
    altitude: '~3,810 m',
    grade: 'Easy \u2013 Moderate',
    tagline: 'Lord Curzon\'s trail and the grandest balcony view of Nanda Devi.',
    gallery: [
      { src: 'IMG_0019_Original.webp', frame: 'mat',
        title: 'Last light\non the range', meta: ['ALPENGLOW', 'SNOWFIELD', 'DUSK'],
        accent: '#c8863c' },
      // a tent taking the weather, seen through falling snow
      { src: 'IMG_0038_Original.webp', frame: 'vignette',
        title: 'The camp takes\nthe weather', meta: ['SNOWFALL', 'CAMP', 'AFTERNOON'],
        accent: '#7d93b4' },
      { src: 'IMG_0043_Original.webp', frame: 'film',
        title: 'Chai, and\nthe whiteout', meta: ['KETTLE', 'WHITEOUT', 'MORNING'],
        accent: '#b06a4e' },
      { src: 'IMG_3717_Original.webp', frame: 'arch',
        title: 'Tents on\nthe snowfield', meta: ['CLEAR', 'CAMP', 'EVENING'],
        accent: '#4d6ba6' }
    ],
    intro: 'Walked and loved by Lord Curzon over a century ago, the Kuari Pass is still the connoisseur\u2019s winter trek. It threads through ancient oak and rhododendron forest, opens onto wide ridgeline campsites, and delivers a front-row, panoramic stare at Nanda Devi \u2014 the second-highest peak in India \u2014 along with Dronagiri, Kamet and Hathi-Ghoda.',
    sections: [
      { h: 'Why it stays with you', p: 'For relatively little effort, the views are absurdly generous. The ridge walk toward the pass feels like strolling along the spine of the Himalaya, with a wall of white giants close enough to touch. In winter, fresh snow turns the whole trail into something out of a fairytale.' },
      { h: 'The journey', p: 'From Rishikesh we drive to the trailhead near Joshimath and walk in via forest and meadow camps to Kuari Pass and the Gorson Bugyal viewpoints. Short days, big rewards, and campsites positioned for sunrise on Nanda Devi.' },
      { h: 'Best for', p: 'Beginners ready for their second step up, families with fit teens, and anyone who wants the iconic Nanda Devi panorama without a strenuous expedition.' }
    ]
  },
  {
    slug: 'kedarkantha',
    theme: 'alpenglow',
    name: 'Kedarkantha',
    folder: 'Kedarkantha trek',
    price: '₹5,099',
    duration: '5 Nights / 6 Days',
    route: 'Dehradun to Dehradun',
    altitude: '~3,810 m',
    grade: 'Easy \u2013 Moderate',
    tagline: 'India\u2019s quintessential winter summit \u2014 frozen pine camps, Juda Ka Talab, and a 360\u00b0 sunrise in snow.',
    gallery: [
      // lead plate: orange & saffron dome tents pitched in fresh snow below deodar pines
      { src: 'camp-pines.webp', frame: 'mat',
        title: 'Snow camp under the pines', sub: 'Saffron and orange domes dug into fresh powder below the treeline' },
      // blue-hour camp tents as the sun dips behind the ridge
      { src: 'dusk-tents.webp', frame: 'arch',
        title: 'Blue hour at camp', sub: 'Last sun cresting the snow ridge while camp cools to cobalt' },
      // morning light piercing snow-dusted Himalayan cedars
      { src: 'pine-canopy.webp', frame: 'deckle',
        title: 'Sun through frozen cedar', sub: 'Clear winter air and towering snow-laden oaks on the climb out of Sankri' },
      // Juda Ka Talab — the iconic frozen alpine lake
      { src: 'juda-ka-talab.webp', frame: 'film',
        title: 'Juda Ka Talab, frozen', sub: 'A high-altitude mirror locked in winter ice, ringed by pine and quiet' },
      // golden sunrise flare along the summit snow ridge
      { src: 'dawn-ridge.webp', frame: 'vignette',
        title: 'First light on the crest', sub: 'Watching the sun break over the snow line from the final ridge' },
      // solitary pause on the summit stone
      { src: 'summit-quiet.webp', frame: 'arch',
        title: 'Quiet at 3,810 m', sub: 'A pause on the summit rock while blue Garhwal valleys wake below' },
      // wide-armed summit panorama facing the wall of snow giants
      { src: 'summit-crest.webp', frame: 'mat',
        title: 'The 360\u00b0 horizon', sub: 'Swargarohini, Bandarpoonch and Black Peak lined up in clear winter sky' }
    ],
    intro: 'If you have ever pictured a classic Himalayan winter trek, it looks like Kedarkantha. Starting from the timbered mountain village of Sankri, the trail climbs through snow-quiet oak and pine forests to the frozen mirror of Juda Ka Talab, then pitches camp in wide white clearings before an unforgettable pre-dawn push. At sunrise, the summit at 3,810 m catches first alpenglow across a 360\u00b0 crown of Garhwal giants.',
    sections: [
      { h: 'Why it stays with you', p: 'Every campsite on Kedarkantha feels like a postcard you stepped inside \u2014 glowing tents sunk in fresh powder beneath tall deodars, the crunch of frost before dawn, and a summit morning where Swargarohini, Bandarpoonch, Kala Nag and Draupadi Ka Danda light up rose-gold all around you.' },
      { h: 'The journey', p: 'We drive out of Dehradun into the Govind Wildlife Sanctuary to Sankri, then ascend at an easy rhythm via Juda Ka Talab and Kedarkantha Base Camp. Summit day begins under stars with headlamps tracing the ridge, rewarding you with sunrise at the top before descending through pine clearings back to Sankri.' },
      { h: 'Best for', p: 'First-time winter trekkers, groups of friends chasing real Himalayan snow, and anyone wanting a true summit morning without technical climbing.' }
    ]
  }
];
