// Only the bundled expressions below are compiled. A single ellipsis marks
// an object of one to five words. The first column lists verb inflections.
const verbs = `
take takes took taken taking
make makes made making
get gets got gotten getting
give gives gave given giving
go goes went gone going
come comes came coming
put puts putting
turn turns turned turning
keep keeps kept keeping
bring brings brought bringing
break breaks broke broken breaking
look looks looked looking
run runs ran running
find finds found finding
set sets setting
pay pays paid paying
pick picks picked picking
point points pointed pointing
carry carries carried carrying
deal deals dealt dealing
call calls called calling
work works worked working
figure figures figured figuring
fall falls fell fallen falling
drift drifts drifted drifting
cut cuts cutting
do does did done doing
play plays played playing
draw draws drew drawn drawing
hold holds held holding
catch catches caught catching
lose loses lost losing
bear bears bore borne bearing
depend depends depended depending
lead leads led leading
rely relies relied relying
focus focuses focused focusing focussed focussing
end ends ended ending
stand stands stood standing
show shows showed shown showing
build builds built building
reach reaches reached reaching
hit hits hitting
raise raises raised raising
face faces faced facing
`

const entries = `
take … for granted|认为……理所当然
take … into account|把……考虑在内
take … into consideration|考虑到……
take … seriously|认真对待……
take … by surprise|使……措手不及
take care of|照顾，处理
take part in|参加
take place|发生，举行
take advantage of|利用
take a look at|看一看
take action|采取行动
take a break|休息一下
take off|起飞，脱下
take over|接管
take up|开始从事，占据
take on|承担，呈现
make … clear|把……说清楚
make … possible|使……成为可能
make sense of|理解，弄懂
make sense|有道理
make sure|确保
make a difference|产生影响
make a decision|作出决定
make progress|取得进展
make use of|利用
make up for|弥补
make up|组成，编造，和好
make ends meet|使收支平衡
make the most of|充分利用
get rid of|摆脱
get along with|与……相处
get away with|做了坏事却逃过惩罚
get back to|回复，回到
get over|克服，恢复
get through|度过，接通
get used to|习惯于
give up|放弃
give in|让步
give rise to|引起
give … a hand|帮……一把
go all out|全力以赴，尽一切努力
go through|经历，仔细检查
go over|仔细检查，复习
go on|继续，发生
go out of … way|特意费力做某事
come up with|想出，提出
come across|偶然遇见
come to terms with|逐渐接受
come into play|开始起作用
put up with|忍受
put off|推迟
put … off|推迟，使……却步
put forward|提出
turn … down|拒绝，调低
turn down|拒绝，调低
turn out|结果是，证明是
turn into|变成
turn to|求助于，转向
keep … in mind|记住……
keep in mind|记住
keep up with|跟上
keep track of|追踪，记录
keep an eye on|留意，照看
bring up|提出，抚养
bring about|导致，带来
break down|出故障，分解
break the ice|打破僵局
break up|分手，解散
look forward to|期待
look after|照顾
look for|寻找
look into|调查
look up to|敬仰
look up|查阅，抬头看
look … up|查阅……
look out for|留意，当心
look back on|回顾
run out of|用完，耗尽
run into|偶遇，碰到困难
run a business|经营企业
find out|查明，发现
set up|建立，设置
set … up|建立，安排
set out to|着手做
pay attention to|注意
pay off|取得回报，还清
pick up|拿起，接人，学会
pick … up|拿起，接走，学会
point out|指出
carry out|执行，开展
carry on|继续
deal with|处理，应对
call off|取消
call … off|取消……
call for|要求，需要
work out|解决，锻炼
figure out|弄明白
figure … out|弄清楚……
fall apart|破裂，崩溃
fall behind|落后
drift apart|逐渐分离，渐行渐远
cut down on|减少
do away with|废除，去掉
play a role in|在……中发挥作用
play an important role in|在……中起重要作用
draw a conclusion|得出结论
draw attention to|引起对……的注意
hold on to|抓紧，保留
hold … back|阻碍，抑制
catch up with|赶上
lose track of|忘记，失去联系
bear … in mind|牢记……
bear in mind|牢记
depend on|取决于，依赖
lead to|导致，通向
rely on|依靠
focus on|专注于
end up|最终，结果
stand for|代表
stand out|突出，显眼
show up|出现
build on|以……为基础
reach an agreement|达成协议
hit the nail on the head|一针见血
raise awareness|提高认识
face the music|承担后果
a piece of cake|轻而易举的事
once in a blue moon|极少地
under the weather|身体不适
on the other hand|另一方面
in other words|换句话说
as a result of|由于
as a result|因此
as well as|以及
as soon as|一……就……
as long as|只要
as far as|就……而言
in terms of|在……方面
in order to|为了
in spite of|尽管
in addition to|除……之外还
in the long run|从长远看
in fact|事实上
in general|通常，总体而言
in particular|尤其
in advance|提前
in charge of|负责
on behalf of|代表
on purpose|故意地
out of the blue|出乎意料地
by the way|顺便说一下
at the same time|同时
at least|至少
for example|例如
according to|根据
because of|由于
due to|由于
instead of|代替
rather than|而不是
even though|尽管
so far|到目前为止
a great deal of|大量的
heavy rain|大雨
strong evidence|有力的证据
`

const heads = new Map(verbs.trim().split('\n').map(line => [line.split(' ')[0], line.split(' ')]))
const objectPattern = "(?:(?!(?:and|or|but|that|which|who|when|if|because)\\b)[a-z]+(?:['’][a-z]+)?\\s+){1,5}?"
type Entry = { term: string; meaning: string; pattern: RegExp; heads: string[] }
const phrases = new Map<string, Entry>()
const byHead = new Map<string, Entry[]>()
for (const row of entries.trim().split('\n')) {
  const [term, meaning] = row.split('|')
  const [head, ...rest] = term.split(' ')
  const forms = heads.get(head) ?? [head]
  const tail = rest.join(' ').replaceAll(' ', '\\s+').replace('…\\s+', objectPattern)
  const pattern = new RegExp('(?:' + forms.join('|') + ')\\s+' + tail + "(?![\\p{Script=Latin}0-9_]|['’][a-z])", 'iyu')
  const entry = { term, meaning, pattern, heads: forms }
  phrases.set(term, entry)
  for (const form of forms) byHead.set(form, [...(byHead.get(form) ?? []), entry])
}

export function phraseEntry(term: string) {
  return phrases.get(term.trim().toLowerCase().replace(/\s+/g, ' '))
}

export type PhraseMatch = { term: string; meaning: string; surface: string; start: number; end: number }

export function phraseAt(text: string, offset: number, length: number): PhraseMatch | undefined {
  let best: PhraseMatch | undefined
  for (const token of text.matchAll(/[\p{Script=Latin}0-9_]+(?:['’][a-z]+)*/giu)) {
    const start = token.index
    if (start > offset) break
    if (start + token[0].length + 120 < offset) continue
    for (const { term, meaning, pattern } of byHead.get(token[0].toLowerCase()) ?? []) {
      pattern.lastIndex = start
      const surface = pattern.exec(text)?.[0]
      if (!surface || (best && best.surface.length >= surface.length)) continue
      const end = start + surface.length
      if (end < offset + length) continue
      // A selected object alone (e.g. "help" in "took his help for granted") is not a phrase cue.
      if (term.includes('…') && offset >= start + token[0].length) {
        const tail = term.split('… ')[1].split(' ')[0]
        const suffix = surface.toLowerCase().lastIndexOf(tail)
        if (offset + length <= start + suffix) continue
      }
      best = { term, meaning, surface, start, end }
    }
  }
  return best
}

export function phraseSurface(term: string, sentence?: string) {
  const entry = phraseEntry(term)
  if (entry && sentence) {
    for (const token of sentence.matchAll(/[\p{Script=Latin}0-9_]+(?:['’][a-z]+)*/giu)) {
      if (!entry.heads.includes(token[0].toLowerCase())) continue
      entry.pattern.lastIndex = token.index
      const hit = entry.pattern.exec(sentence)
      if (hit) return hit[0]
    }
  }
  return term
}
