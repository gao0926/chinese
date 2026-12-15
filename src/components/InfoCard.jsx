import { speak, stopSpeech } from '../lib/speech';

function PinyinGroups({ groups, cap, renderItem, emptyText, onBadge }) {
  return groups.map(({ py, ...rest }) => {
    const items = (rest.words || rest.chars).slice(0, cap);
    return (
      <div className="word-group" key={py}>
        <button className="py-badge" onClick={() => onBadge(py)}>{py}</button>
        <div className="chips">
          {items.length === 0
            ? <span className="empty-note">{emptyText}</span>
            : items.map(renderItem)}
        </div>
      </div>
    );
  });
}

export default function InfoCard({ info, onSelect, onNotice }) {
  const {
    char, pinyins, strokeCount, radical, radicalName, struct,
    wordGroups, homophones, similar, sameRadical,
  } = info;

  /* 朗读某个读音：单字 TTS 只会读默认音，用该读音的组词带出正确发音 */
  const speakReading = (py) => {
    const group = wordGroups.find((g) => g.py === py);
    const word = group?.words[0];
    if (word || pinyins.length === 1) {
      speak(word || char);
    } else {
      stopSpeech();
      onNotice(`暂时没有“${py}”的示范词，无法点读这个音。`);
    }
  };

  const charChip = (extraClass, bg) => (c) => (
    <button
      key={c}
      className={'chip radical-char ' + extraClass}
      style={bg ? { background: bg } : undefined}
      onClick={() => onSelect(c)}
    >{c}</button>
  );

  return (
    <div className="card info">
      <div className="char-line">
        <div className="big-char">{char}</div>
        <div className="pinyins">
          {pinyins.map((py) => (
            <button className="pinyin" key={py} onClick={() => speakReading(py)}>{py}</button>
          ))}
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <div className="label">笔 画</div>
          <div className="value">{strokeCount ? `${strokeCount} 笔` : '—'}</div>
        </div>
        <div className="stat">
          <div className="label">部 首</div>
          <div className="value">{radical || '—'}</div>
          <div className="sub">{radicalName}</div>
        </div>
        <div className="stat">
          <div className="label">结 构</div>
          <div className="value">{struct || '—'}</div>
        </div>
      </div>

      <div className="section">
        <h3><span className="dot" style={{ background: 'var(--sun)' }} />组词（按读音 · 点一点，读一读）</h3>
        {wordGroups.length === 0
          ? <span className="empty-note">这个字暂时没有收录组词～</span>
          : (
            <PinyinGroups
              groups={wordGroups}
              cap={8}
              onBadge={speakReading}
              emptyText="这个读音暂时没有收录词语～"
              renderItem={(w) => (
                <button key={w} className="chip" onClick={() => speak(w)}>{w}</button>
              )}
            />
          )}
      </div>

      <div className="section">
        <h3><span className="dot" style={{ background: 'var(--sky)' }} />同音字（读音一样的字）</h3>
        {homophones.length === 0
          ? <span className="empty-note">暂时没有读音数据～</span>
          : (
            <PinyinGroups
              groups={homophones}
              cap={10}
              onBadge={speakReading}
              emptyText="常用字里暂时没有找到同音字～"
              renderItem={charChip('', 'var(--tint-sky)')}
            />
          )}
      </div>

      <div className="section">
        <h3><span className="dot" style={{ background: 'var(--leaf)' }} />形近字（长得像，要分清）</h3>
        <div className="chips">
          {similar.length === 0
            ? <span className="empty-note">这个字暂时没有收录形近字～</span>
            : similar.map(charChip('', 'var(--tint-leaf)'))}
        </div>
      </div>

      <div className="section">
        <h3>
          <span className="dot" style={{ background: 'var(--grid-red)' }} />
          同部首的字 {radical && <span className="radical-label">（{radical} · {radicalName}）</span>}
        </h3>
        <div className="chips">
          {sameRadical.length === 0
            ? <span className="empty-note">暂时没有找到同部首的常用字～</span>
            : sameRadical.slice(0, 14).map(charChip(''))}
        </div>
      </div>
    </div>
  );
}
