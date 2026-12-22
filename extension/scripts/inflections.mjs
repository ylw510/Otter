// Keep irregular forms together. Do not confuse derived words (runner, reading
// room, etc.) with inflections by matching arbitrary prefixes or suffixes.
const irregular = `
be am is are was were been being
have has had having
do does did done doing
go goes went gone going
run runs ran running
come comes came coming
become becomes became becoming
begin begins began begun beginning
hide hides hid hidden hiding
blow blows blew blown blowing
bite bites bit bitten biting
beat beats beaten beating
bear bears bore borne born bearing
bend bends bent bending
bind binds bound binding
bleed bleeds bled bleeding
burn burns burned burnt burning
cost costs costing
deal deals dealt dealing
dig digs dug digging
dream dreams dreamed dreamt dreaming
feed feeds fed feeding
forgive forgives forgave forgiven forgiving
freeze freezes froze frozen freezing
hang hangs hung hanged hanging
hurt hurts hurting
lay lays laid laying
lend lends lent lending
light lights lit lighting lighted lighter lightest
mean means meant meaning
prove proves proved proven proving
quit quits quitting
ring rings rang rung ringing
seek seeks sought seeking
shake shakes shook shaken shaking
shine shines shone shined shining
shoot shoots shot shooting
shut shuts shutting
sink sinks sank sunk sinking
slide slides slid sliding
smell smells smelled smelt smelling
spell spells spelled spelt spelling
steal steals stole stolen stealing
stick sticks stuck sticking
strike strikes struck stricken striking
tear tears tore torn tearing
wake wakes woke woken waking
sweep sweeps swept sweeping
throw throws threw thrown throwing
weave weaves wove woven weaving
wind winds wound winding
give gives gave given giving
take takes took taken taking
make makes made making
see sees saw seen seeing
get gets got gotten getting
eat eats ate eaten eating
drink drinks drank drunk drinking
sing sings sang sung singing
swim swims swam swum swimming
sit sits sat sitting
stand stands stood standing
speak speaks spoke spoken speaking
write writes wrote written writing
drive drives drove driven driving
ride rides rode ridden riding
rise rises rose risen rising
fall falls fell fallen falling
fly flies flew flown flying
grow grows grew grown growing
know knows knew known knowing
show shows showed shown showing
draw draws drew drawn drawing
choose chooses chose chosen choosing
break breaks broke broken breaking
wear wears wore worn wearing
forget forgets forgot forgotten forgetting
find finds found finding
think thinks thought thinking
teach teaches taught teaching
catch catches caught catching
buy buys bought buying
bring brings brought bringing
fight fights fought fighting
tell tells told telling
sell sells sold selling
say says said saying
pay pays paid paying
keep keeps kept keeping
sleep sleeps slept sleeping
leave leaves left leaving
feel feels felt feeling
meet meets met meeting
lose loses lost losing
win wins won winning
build builds built building
send sends sent sending
spend spends spent spending
understand understands understood understanding
hold holds held holding
hear hears heard hearing
lead leads led leading
learn learns learned learnt learning
read reads reading
put puts putting
let lets letting
set sets setting
cut cuts cutting
hit hits hitting
lie lies lay lain lying lied
die dies died dying
tie ties tied tying
child children
person people
man men
woman women
foot feet
tooth teeth
goose geese
mouse mice
ox oxen
knife knives
life lives
wife wives
wolf wolves
leaf leaves
shelf shelves
analysis analyses
basis bases
crisis crises
index indices indexes
criterion criteria
phenomenon phenomena
matrix matrices
thesis theses
axis axes
half halves
loaf loaves
calf calves
hero heroes
tomato tomatoes
potato potatoes
datum data
good better best
bad worse worst
far farther farthest further furthest
many more most
little less least
`

// Use the bundled pronunciation dictionary at build time as an allowlist.
// Generate families once, without loading the full English lexicon in tabs.
export function inflectionGroups(dictionary) {
  const groups = irregular.trim().split('\n').map(line => line.split(' '))
  const special = new Set(groups.flat())
  const excluded = new Set('his its news species series means this these those thus always across during morning evening'.split(' '))
  const known = word => Object.hasOwn(dictionary, word) && !excluded.has(word)
  for (const base of Object.keys(dictionary)) {
    if (!/^[a-z]{3,}$/.test(base) || special.has(base) || excluded.has(base)) continue
    const consonantY = /[^aeiou]y$/.test(base)
    const silentE = /[^e]e$/.test(base)
    const canDouble = /[^aeiou][aeiou][bdfglmnprst]$/.test(base)
    const stem = silentE ? base.slice(0, -1) : base
    const forms = new Set([base])
    const add = form => { if (known(form)) forms.add(form) }
    if (consonantY) add(stem.slice(0, -1) + 'ies')
    else if (/(?:s|x|z|ch|sh)$/.test(base)) add(base + 'es')
    // Some predictable plurals (e.g. seducers) are missing from CMUdict.
    else if (/(?:er|or|tion|ment)$/.test(base)) forms.add(base + 's')
    else add(base + 's')
    if (/o$/.test(base)) add(base + 'es')

    const stems = [stem]
    if (canDouble) stems.push(base + base.at(-1))
    for (const root of stems) {
      // A short vowel usually doubles the consonant (hop vs hope).
      if (root === base && canDouble && known(base + 'e')) continue
      add(root + 'ing')
      const past = consonantY ? root.slice(0, -1) + 'ied' : root + (root.endsWith('e') ? 'd' : 'ed')
      add(past)
      const adjective = consonantY ? root.slice(0, -1) + 'i' : root
      if (known(adjective + 'er') && known(adjective + 'est')) {
        add(adjective + 'er')
        add(adjective + 'est')
      }
    }
    if (silentE && forms.has(stem + 'ing') && forms.has(stem + 'ed')) forms.add(base + 's')
    if (forms.size > 1) groups.push([...forms])
  }
  return groups
}
