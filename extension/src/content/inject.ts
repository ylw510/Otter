import { initArticle } from './article'
import { initVocabularyHighlight } from './vocabularyHighlight'
import { initPreferences } from './translation'
import { initHoverExplain } from './hoverExplain'
import { initReturnHighlight } from './returnHighlight'
import { initSelectionMenu } from './selectionMenu'
import { initWritingButtons } from './writingButton'

initSelectionMenu()
initWritingButtons()
const resetHover = initHoverExplain()
initPreferences(resetHover)
initReturnHighlight()
initVocabularyHighlight()
initArticle()
