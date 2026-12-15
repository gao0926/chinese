# 数据源

## 组词（scripts/build-data.mjs）

词源三级：cnchar 词表（优先）→ jieba 词频表（MIT，某读音不足 6 词时按频次补，
要求 2–4 字、全在 8105 表内、CEDICT 有词条且非专有名词/粗俗词）→ 脚本内 EXTRA_WORDS 手工兜底
（姓氏、省份简称、拟声字）。词的逐字读音以 CC-CEDICT 为准归组。
正常构建使用已生成的 generated.json 和 word-groups.json.gz（按读音分组，源自 cnchar、jieba、[CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict)，衍生词表沿用 CC BY-SA 4.0）。dictionary-lock.json 记录两份源文件与产物的 SHA-256。构建按字比对并修复本地静态资源。
只有显式运行 npm run build-data 才会重新生成快照。若 data-src 下没有 cedict_ts.u8 与 jieba-dict.txt，会下载当前版本，请先检查新摘要、教学校验和字表变更，再一起提交快照与清单。

# 年级字表数据源

`src/data/gradeLists.json`（12 册 × 识字表/写字表）由 `node scripts/build-grade-lists.mjs` 生成，
不在构建链上，数据源变化时手动重跑。

## 来源

统编（部编）版小学语文教材，取自国家中小学智慧教育平台（basic.smartedu.cn）。

| 册次 | 版本 | 取数方式 |
|---|---|---|
| 一上 二上 三上 四上 五上 六上 | 2024 新版（根据 2022 年版课程标准修订） | 官方 PDF 文字层，`pdftotext -bbox-layout` 按坐标解析 |
| 一下 二下 三下 | 2024 新版 | PDF 需登录，改抓书末页面图片，人工目视转写到 `transcripts/` |
| 一上（改转写） | 2024 新版 | 有 PDF，但该册双栏混排会让程序把拼音课标成识字课，也走人工转写 |
| 四下 五下 六下 | 旧版（新版预计 2027 春发行） | TapXWorld/ChinaTextbook 仓库 PDF，文字层解析 |

`textbooks/books.json` 记录各册在平台上的 id 与版本；PDF / 文字层 / 页面图片体积大且有版权，
不入库（见 .gitignore）。重取时：目录接口
`https://s-file-1.ykt.cbern.com.cn/zxx/ndrs/resources/tch_material/version/data_version.json`
→ 各 part → 过滤「小学 · 语文 · 统编版」；详情接口
`https://s-file-1.ykt.cbern.com.cn/zxx/ndrv2/resources/tch_material/details/{id}.json`
→ `ti_items` 里 `ti_format=pdf`（把主机名里的 `-private` 去掉即公开地址，部分册次仍需登录）
和 `ti_file_flag=image`（逐页 jpg，公开）。

## 转写格式（transcripts/*.txt）

```
## 识字表
识字1 霜吹落降飘游池入
阅读5 *只很孤单…      ← * 标记书上蓝色的多音字（此前已学，不计入总数）
共 410
## 写字表
…
```

## 校验规则（脚本内）

- 每表解析出的新字数必须等于书末「（共 N 个字）」，否则报错不写文件。
- 识字表跨册去重：新版册次只对新版谱系去重（教材按自身谱系标蓝字）；
  旧版下册接在新版上册之后，对全部已学去重。
- 与书上标注不一致的情况全部在脚本 `KNOWN_READ_COUNTS` 里精确钉死，任何别的偏差都报错：
  二下 449（第 16 课「永」在二上识字表已出现）、三下 251（第 7 课「撒」标蓝但此前任何识字表都没有）、
  四下 211 / 五下 164（旧版接新版，新版提前教了不少字）。
- 下载失败留下的 401 HTML 假 PDF 会被识别并拒绝；缺来源、缺 pdftotext 都会给出明确提示。
- 另做提示：写字表中未在此前识字表出现的字、不在《通用规范汉字表》的字、缺笔画数据的字。

## OCR 工具

`ocr.swift`（macOS Vision）用于辅助定位页面，识别楷体识字表误差较大，最终以人工转写为准。

## 复核记录（verify/）

`verify/*.txt` 是 2026-08-28 由独立子代理在不看 `transcripts/` 的前提下对同一批页面图片重新转写的结果，
与 `transcripts/` 逐行 diff：一下、二下 0 处差异；三下识字表第 17 课「椤」→「椭」（拼音 tuǒ）已据此修正。
