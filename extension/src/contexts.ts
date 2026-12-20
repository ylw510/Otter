import type { Word } from './types'

// Group only the displayed results. A card's ID, schedule and source stay independent.
export function groupContexts(cards: Word[]) {
  const groups = new Map<string, { key: string; cards: Word[]; encounters: number; mastered: number }>()
  for (const card of cards) {
    const key = card.word.trim().toLowerCase().replaceAll('’', "'").replace(/\s+/g, ' ')
    const group = groups.get(key) ?? { key, cards: [], encounters: 0, mastered: 0 }
    group.cards.push(card)
    // Duplicate contexts can be counted in the same document.
    group.encounters = Math.max(group.encounters, card.encounters)
    if (card.mastery === 'mastered') group.mastered++
    groups.set(key, group)
  }
  return [...groups.values()]
}
