const test = require('node:test'), assert = require('node:assert');
const load = () => import('../ui/essay-doc.js');
const strip = (o) => JSON.parse(JSON.stringify(o));
test('文章转 Markdown 再转回来，一样都不少', async () => {
  const { fromMd, toMd, toNode } = await load();
  const src = `# 读《野草》

第一段，**“加粗”**接着汉字，*斜*，~~划掉~~，==标亮的==，\`a*b\`，[官网](https://example.com/a)。  
换了一行

## 大标题

### 中 \\*不是斜\\*

- 一
  - 二
    1. 三
    2. 四
- 五

- [ ] 没做
- [x] 做了

> 引一句
>
> 再引一句

> [!mist]
> 提醒自己

\`\`\`js
const a = 1;
\`\`\`

---

| 甲 | 乙 |
| --- | --- |
| 1 | a\\|b |

![[卡片:abc-1]]

![[卡片:abc-2|整张]]

<details open>
<summary>折起来的 **字**</summary>

里面

- 里面的条

</details>

见 [[文章:e1|另一篇]]。

![海边](/pic/0123456789abcdef.png)
`;
  const a = toNode(fromMd(src)), out = toMd(a, { refs: true }), b = toNode(fromMd(out));
  assert.deepEqual(strip(b.toJSON()), strip(a.toJSON())); assert.equal(toMd(b, { refs: true }), out);
  const kinds = a.content.content.map((n) => n.type.name); for (const k of ['title', 'head', 'item', 'quote', 'tip', 'code', 'rule', 'table', 'card', 'fold', 'pic']) assert.ok(kinds.includes(k), k);
  assert.deepEqual(a.content.content.filter((n) => n.type.name === 'item').map((n) => n.attrs.kind + n.attrs.depth + n.attrs.done), ['ul0false', 'ul1false', 'ol2false', 'ol2false', 'ul0false', 'todo0false', 'todo0true']);
  assert.ok(a.child(1).content.content.some((n) => n.text === '“加粗”' && n.marks[0].type.name === 'strong'));
});
test('正文里像记号的字，存了再读还是字', async () => {
  const { schema, toMd, fromMd, toNode } = await load();
  for (const t of ['# 不是标题', '- 不是列表', '1. 不是编号', '> 不是引用', '**不粗** *不斜* ==不亮== ~~不划~~', 'a_b_c _d_ [x](甲) `c` <b>', '| 不是 | 表 |', '\\ 反斜 &amp; [[x]] ![[卡片:a]]', '---', '+ 加', '[!note] x', '=== 三个']) {
    const d = schema.node('doc', null, [schema.node('title'), schema.node('para', null, [schema.text(t)])]), r = toNode(fromMd(toMd(d, { refs: true }))); assert.equal(r.childCount, 2, t); assert.equal(r.child(1).type.name, 'para', t); assert.equal(r.child(1).textContent, t); assert.ok(r.child(1).content.content.every((n) => !n.marks.length), t);
  }
});
test('随手写坏的 Markdown 也不会读崩', async () => {
  const { fromMd, toNode } = await load();
  for (const s of ['', '\n\n', '<details>\n<summary>没关', '| a |\n| - |', '- \n- a\n\n  第二段\n\n  > 引\n', '1. a\n   ```\n   x\n   ```', '<script>x</script>', '</details>', '![x](https://a.com/b.png)', '* * *', '# 一\n# 二', '---\ntitle: x\n---\n正文', '- # 标题在列表里', '> - 引用里的列表\n>   - 二', '| a | b |\n| - | - |\n| 1 |', '**没关上', '[x](javascript:alert(1))'])
    assert.doesNotThrow(() => toNode(fromMd(s)), s);
  assert.ok(!JSON.stringify(fromMd('[x](javascript:alert(1))')).includes('link'));
});
test('字数、摘要、编号', async () => {
  const { fromMd, toNode, gist, numbers, words, toMd } = await load();
  assert.equal(words('我读 two words，don’t'), 5);
  const d = toNode(fromMd('# 题\n\n1. a\n2. b\n   1. c\n3. d\n\n空\n\n1. e\n\n![[卡片:k]]\n\n[[文章:z|别的]]')), g = gist(d), n = []; numbers(d, (_m, _p, k) => n.push(k));
  assert.deepEqual(n, [1, 2, 1, 3, 1]); assert.deepEqual([g.title, g.cards, g.refs], ['题', ['k'], ['z']]);
  assert.match(toMd(d, { x: () => ({ quote: '一句', title: '书', author: '人', note: '想法' }) }), /> 一句\n>\n> —— 人 《书》\n\n想法/);
});
