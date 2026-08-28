/* 田字格背景线（书写卡与听写共用） */
export const GRID_LINES = (
  <svg className="bg" width="100%" height="100%" viewBox="0 0 320 320">
    <line x1="160" y1="8" x2="160" y2="312" stroke="#F0A89E" strokeWidth="2" strokeDasharray="8 6" />
    <line x1="8" y1="160" x2="312" y2="160" stroke="#F0A89E" strokeWidth="2" strokeDasharray="8 6" />
    <line x1="14" y1="14" x2="306" y2="306" stroke="#F8D5CF" strokeWidth="1.5" strokeDasharray="6 8" />
    <line x1="306" y1="14" x2="14" y2="306" stroke="#F8D5CF" strokeWidth="1.5" strokeDasharray="6 8" />
  </svg>
);

/* HanziWriter 统一配色 / 判定参数 */
export const WRITER_STYLE = {
  strokeColor: '#41322B', radicalColor: '#E14B3B',
  outlineColor: '#EBDFCB', drawingColor: '#4D8FD1', drawingWidth: 22,
  leniency: 1.4, // 放宽笔画判定，适合低龄手部控制
};
