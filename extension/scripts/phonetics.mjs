// CMUdict uses ARPAbet with numeric stress marks. Convert to broad American IPA.
const phones = {
  AA: 'ɑ', AE: 'æ', AH: 'ʌ', AO: 'ɔ', AW: 'aʊ', AY: 'aɪ', EH: 'ɛ', ER: 'ɝ',
  EY: 'eɪ', IH: 'ɪ', IY: 'i', OW: 'oʊ', OY: 'ɔɪ', UH: 'ʊ', UW: 'u',
  B: 'b', CH: 'tʃ', D: 'd', DH: 'ð', F: 'f', G: 'ɡ', HH: 'h', JH: 'dʒ',
  K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', P: 'p', R: 'ɹ', S: 's', SH: 'ʃ',
  T: 't', TH: 'θ', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ',
}
const clusters = new Set([
  'P L', 'P R', 'B L', 'B R', 'T R', 'D R', 'K L', 'K R', 'K W', 'G L', 'G R',
  'F L', 'F R', 'TH R', 'SH R', 'S L', 'S M', 'S N', 'S P', 'S T', 'S K', 'S W',
  'S P L', 'S P R', 'S T R', 'S K R', 'S K W', 'T W', 'D W', 'P Y', 'B Y', 'M Y',
  'F Y', 'V Y', 'K Y', 'HH Y', 'G Y', 'S K Y',
])

export function toIpa(pronunciation) {
  const tokens = pronunciation.split(' ')
  const multiple = tokens.filter(t => /\d$/.test(t)).length > 1
  let result = ''
  let consonants = []
  for (const token of tokens) {
    const sound = token.replace(/\d$/, '')
    if (!phones[sound]) return ''
    if (token === sound) {
      consonants.push(sound)
      continue
    }
    const stress = !multiple ? '' : token.endsWith('1') ? 'ˈ' : token.endsWith('2') ? 'ˌ' : ''
    // Put stress before the longest plausible onset, not between it and the vowel.
    while (result && (consonants.length > 1 && !clusters.has(consonants.join(' ')) || consonants[0] === 'NG')) {
      result += phones[consonants.shift()]
    }
    result += stress + consonants.map(c => phones[c]).join('')
    result += token === 'AH0' ? 'ə' : token === 'ER0' ? 'ɚ' : phones[sound]
    consonants = []
  }
  return result + consonants.map(c => phones[c]).join('')
}
