const FarmFrogEnergy = (() => {
  const base = 200;
  const reserve = 50;
  const usingReserve = energy => !!energy.d && energy.helperReserveDay === energy.d;
  const budget = energy => Math.max(0, energy.hp - (usingReserve(energy) ? 0 : reserve));

  function setActive(state, energy, active, spendReserve = false) {
    if (active && (!state.helper || energy.hp <= (spendReserve ? 0 : reserve))) return false;
    state.helperOn = active;
    if (active && spendReserve) energy.helperReserveDay = energy.d;
    else delete energy.helperReserveDay;
    return true;
  }

  function pauseIfNeeded(state, energy) {
    return state.helper && state.helperOn && budget(energy) <= 0 && setActive(state, energy, false);
  }

  function button(state, energy) {
    const label = state.helperOn ? '勤劳模式：开' : energy.hp <= 0 ? '体力已用完' :
      energy.hp <= reserve ? '继续收菜' : '开启勤劳模式';
    return `<button class="btn ${state.helperOn ? 'green' : 'ghost'} sm" data-act="tog-helper" type="button"${!state.helperOn && energy.hp <= 0 ? ' disabled' : ''}>${label}</button>`;
  }

  function hint(state, energy) {
    if (energy.hp <= 0) return '体力用完了，仍可以手动收菜。';
    if (state.helperOn && usingReserve(energy)) return '本次开启会使用留给野外的体力。关闭或跨天后恢复默认保留。';
    if (state.helper && energy.hp <= reserve) return '剩余体力留给野外。想继续自动收菜，可以手动开启。';
    return `自动收菜会给野外保留 ${reserve} 点体力。`;
  }

  return Object.freeze({base, reserve, budget, setActive, pauseIfNeeded, button, hint});
})();
