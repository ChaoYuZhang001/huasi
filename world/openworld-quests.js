// Playable Open-World Sect Governance & Commission System (各大门派掌事与江湖令任务系统):
// - Every major region is administered by its real Wuxia sect organization & patrolling enforcers.
// - Provides 5 fully playable, end-to-end completable open-world commissions with live distance tracking,
//   golden radar objective beacons, coin/standing rewards, and seamless progression via EITHER
//   real-time F-key sword combat OR formal E-key 3-round martial duels!

export const SECT_GOVERNANCE = Object.freeze({
  town:     { org: '三四镇镇守司',     chief: '周掌柜 · 镇守执事', enforcerTitle: '巡街义勇',     motto: '市井安宁，禁绝私斗毁物' },
  temple:   { org: '少林罗汉堂 · 戒律院', chief: '慧觉 · 罗汉首座',   enforcerTitle: '戒律院武僧',   motto: '嵩山清净地，守戒以武会友' },
  wudang:   { org: '武当紫霄宫监院',   chief: '清微 · 紫霄监院',   enforcerTitle: '巡山执法道长', motto: '天柱清修，玄门护道' },
  huashan:  { org: '华山剑阁执事堂',   chief: '岳青 · 剑阁执事',   enforcerTitle: '华山护崖剑客', motto: '华岳险峰，剑律严明' },
  emei:     { org: '峨眉华藏寺戒律堂', chief: '静仪 · 华藏执事',   enforcerTitle: '峨眉巡山女侠', motto: '舍身崖云海，护法安民' },
  kunlun:   { org: '昆仑雪顶护法坛',   chief: '苍岚 · 守雪长老',   enforcerTitle: '昆仑守雪护法', motto: '万山之祖，凛雪守界' },
  sanjiang: { org: '双溪渡水运公所',   chief: '老艄公 · 渡口执事', enforcerTitle: '水驿巡丁',     motto: '江道畅通，护航商旅' },
  escort:   { org: '平川总镖局',       chief: '震川 · 总镖头',     enforcerTitle: '护路镖师',     motto: '官道镖旗所至，宵小退避' }
});

export const OPENWORLD_COMMISSIONS = Object.freeze([
  {
    id: 'town-spar',
    region: 'town',
    org: '三四镇镇守司',
    title: '江湖试剑 · 切磋镖师铁虎',
    targetKey: 'spar:town',
    targetName: '南来镖师 · 铁虎',
    hint: '走近铁虎按 E 正式拆招，或直接按 F 拔剑实战交手！',
    rewardCoins: 18,
    token: '三四镇安民令'
  },
  {
    id: 'highway-bandit',
    region: 'town',
    org: '三四镇镇守司',
    title: '官道肃清 · 击退拦路山匪',
    targetKey: 'encounter:bandit-bridge',
    targetName: '黑风寨刀客 · 独眼彪',
    hint: '沿雷达金色星标前往东官道，按 F 实战击退或 E 拆招制伏独眼彪！',
    rewardCoins: 35,
    token: '官道缉盗赏牌'
  },
  {
    id: 'shaolin-trial',
    region: 'temple',
    org: '少林罗汉堂 · 戒律院',
    title: '嵩山论武 · 少林武僧试炼',
    targetKey: 'spar:temple',
    targetName: '少林武僧 · 慧觉',
    hint: '按 M 地图或 G 御风前往少林寺，与慧觉大师切磋（F 实战 / E 拆招）！',
    rewardCoins: 40,
    token: '少林客卿腰牌'
  },
  {
    id: 'wudang-trial',
    region: 'wudang',
    org: '武当紫霄宫监院',
    title: '天柱问剑 · 武当金顶试招',
    targetKey: 'spar:wudang',
    targetName: '武当道长 · 清微',
    hint: '登临武当山天柱峰，与清微道长过招切磋！',
    rewardCoins: 45,
    token: '武当青云令'
  },
  {
    id: 'kunlun-trial',
    region: 'kunlun',
    org: '昆仑雪顶护法坛',
    title: '雪顶护法 · 昆仑守雪试炼',
    targetKey: 'spar:kunlun',
    targetName: '昆仑守雪人 · 苍岚',
    hint: '登顶昆仑雪谷，与守雪人苍岚切磋印证武艺！',
    rewardCoins: 60,
    token: '全境护法大侠令'
  }
]);

export function createOpenWorldQuestSystem({
  onUpdate = null,
  onComplete = null
} = {}) {
  const completed = new Set();
  const tokens = [];
  let activeIndex = 0;
  let hudEl = null;
  let styleEl = null;

  function ensureHud() {
    if (typeof document === 'undefined' || hudEl) return;
    styleEl = document.createElement('style');
    styleEl.id = 'owQuestCss';
    styleEl.textContent = `
      #owQuestHud{position:fixed;top:64px;left:16px;z-index:26;width:min(290px,calc(100vw - 32px));
        padding:10px 13px;border-radius:12px;background:rgba(12,15,20,.68);
        backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
        border:1px solid rgba(232,198,118,.28);color:#f4ecdc;font:12.5px/1.45 'Noto Serif SC','PingFang SC',serif;
        box-shadow:0 8px 24px rgba(0,0,0,.35);pointer-events:none;transition:opacity .25s ease}
      #owQuestHud[hidden]{display:none}
      #owQuestHud .owq-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px}
      #owQuestHud .owq-org{font-size:11px;letter-spacing:.12em;color:#e6c474;font-weight:600}
      #owQuestHud .owq-order{font-size:10.5px;padding:1px 7px;border-radius:99px;background:rgba(68,148,108,.26);color:#9ee8c2;border:1px solid rgba(118,224,168,.32)}
      #owQuestHud .owq-order.is-wanted{background:rgba(196,42,32,.36);color:#ffb4a8;border-color:rgba(255,108,88,.55);animation:owqPulse 1s infinite}
      #owQuestHud .owq-title{font-size:13.5px;font-weight:700;color:#fff7e4;margin-bottom:3px}
      #owQuestHud .owq-hint{font-size:11.5px;color:rgba(244,236,220,.82);line-height:1.4}
      #owQuestHud .owq-foot{display:flex;justify-content:space-between;margin-top:6px;padding-top:5px;border-top:1px solid rgba(255,255,255,.10);font-size:11px;color:#d6c69e}
      @keyframes owqPulse{0%,100%{opacity:1}50%{opacity:.55}}
      @media (max-width:640px){#owQuestHud{top:56px;left:10px;width:min(240px,calc(100vw - 20px));padding:8px 10px;font-size:11.5px}}
    `;
    document.head.appendChild(styleEl);
    hudEl = document.createElement('aside');
    hudEl.id = 'owQuestHud';
    hudEl.hidden = true;
    hudEl.setAttribute('aria-label', '门派江湖令');
    document.body.appendChild(hudEl);
  }

  function currentCommission() {
    for (let i = activeIndex; i < OPENWORLD_COMMISSIONS.length; i++) {
      if (!completed.has(OPENWORLD_COMMISSIONS[i].id)) {
        activeIndex = i;
        return OPENWORLD_COMMISSIONS[i];
      }
    }
    for (let i = 0; i < OPENWORLD_COMMISSIONS.length; i++) {
      if (!completed.has(OPENWORLD_COMMISSIONS[i].id)) {
        activeIndex = i;
        return OPENWORLD_COMMISSIONS[i];
      }
    }
    return null;
  }

  function recordTargetDefeated(targetKey) {
    if (!targetKey) return null;
    const match = OPENWORLD_COMMISSIONS.find(c => c.targetKey === targetKey && !completed.has(c.id));
    if (!match) return null;
    completed.add(match.id);
    if (match.token && !tokens.includes(match.token)) tokens.push(match.token);
    // Advance activeIndex to next uncompleted commission
    currentCommission();
    onComplete?.(match, snapshot());
    onUpdate?.(snapshot());
    return match;
  }

  function updateHud({
    visible = true,
    region = 'town',
    playerPos = null,
    targetPos = null,
    heat = 0,
    chivalry = 0
  } = {}) {
    ensureHud();
    if (!hudEl) return;
    hudEl.hidden = !visible;
    if (!visible) return;

    const gov = SECT_GOVERNANCE[region] || SECT_GOVERNANCE.town;
    const active = currentCommission();
    const dist = (playerPos && targetPos)
      ? Math.round(Math.hypot(targetPos.x - playerPos.x, targetPos.z - playerPos.z))
      : null;

    const orderText = heat > 0
      ? `戒律通缉 ${'★'.repeat(Math.min(3, heat))}`
      : (chivalry >= 20 ? '名重一方' : '秩序井然');

    if (active) {
      hudEl.innerHTML = `
        <div class="owq-head">
          <span class="owq-org">${gov.org}</span>
          <span class="owq-order ${heat > 0 ? 'is-wanted' : ''}">${orderText}</span>
        </div>
        <div class="owq-title">✦ ${active.title}</div>
        <div class="owq-hint">${active.hint}</div>
        <div class="owq-foot">
          <span>江湖令 ${completed.size}/${OPENWORLD_COMMISSIONS.length}</span>
          <span>${dist !== null ? `距目标 ${dist} 米` : `赏 ${active.rewardCoins} 钱`}</span>
        </div>`;
    } else {
      hudEl.innerHTML = `
        <div class="owq-head">
          <span class="owq-org">${gov.org}</span>
          <span class="owq-order ${heat > 0 ? 'is-wanted' : ''}">${orderText}</span>
        </div>
        <div class="owq-title">✦ 五境门派江湖令已全部圆满</div>
        <div class="owq-hint">各大门派皆已赐牌认可 · 随时可找掌事或高人再行切磋。</div>
        <div class="owq-foot">
          <span>江湖令 ${completed.size}/${OPENWORLD_COMMISSIONS.length}</span>
          <span>令牌 ×${tokens.length}</span>
        </div>`;
    }
  }

  function snapshot() {
    const active = currentCommission();
    return {
      completed: [...completed],
      completedCount: completed.size,
      total: OPENWORLD_COMMISSIONS.length,
      tokens: [...tokens],
      activeId: active?.id || null,
      activeTitle: active?.title || null,
      activeTargetKey: active?.targetKey || null,
      activeRegion: active?.region || null
    };
  }

  function hide() {
    if (hudEl) hudEl.hidden = true;
  }

  return {
    currentCommission,
    recordTargetDefeated,
    updateHud,
    hide,
    snapshot
  };
}
