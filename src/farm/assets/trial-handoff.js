'use strict';

// An additive record inside the player's existing revision-checked cloud save.
const FarmTrialHandoff = (() => {
  const version = 1;
  const moments = ['level', 'wild', 'giant', 'social', 'rewards'];
  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const isRecord = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
  const amount = value => Number.isSafeInteger(value) && value > 0 ? value : 0;

  function record(state) {
    if (!isRecord(state.trialHandoff) || state.trialHandoff.v !== version) {
      state.trialHandoff = {v:version,xp:0,webPaid:{},settled:{},hidden:{},sign7:false,giantTaken:false,
        prompt:{day:'',count:0,seen:{}}};
    }
    const handoff = state.trialHandoff;
    for (const key of ['webPaid', 'settled', 'hidden']) {
      if (!isRecord(handoff[key])) handoff[key] = {};
    }
    if (!isRecord(handoff.prompt)) handoff.prompt = {day:'',count:0,seen:{}};
    if (!isRecord(handoff.prompt.seen)) handoff.prompt.seen = {};
    return handoff;
  }

  function reward(gems, web = false) {
    const initial = amount(gems);
    const formal = initial <= 2 ? initial : Math.floor(initial * 4 / 5);
    return web && formal ? Math.max(1, Math.floor(formal * 3 / 5)) : formal;
  }

  function levelCount(level, experience, need) {
    if (!Number.isSafeInteger(level) || level < 1) return 0;
    let levels = 0;
    let remaining = amount(experience);
    while (remaining > 0) {
      const required = need(level + levels);
      if (!Number.isSafeInteger(required) || required < 1 || remaining < required) break;
      remaining -= required;
      levels++;
    }
    return levels;
  }

  function pending(state, achievements, need) {
    const handoff = record(state);
    const xp = amount(handoff.xp);
    const existing = amount(state.xp);
    const levels = xp ? levelCount(state.lvl, Math.min(Number.MAX_SAFE_INTEGER, existing + xp), need) : 0;
    const awards = [];
    achievements.forEach((row, index) => {
      if (handoff.settled[index] === true) return;
      const actual = row[4];
      if (state.ach?.[index] && has(handoff.webPaid, index)) {
        const expectedOnWeb = reward(actual.g, true);
        const paid = handoff.webPaid[index];
        const difference = reward(actual.g) - paid;
        if (paid === expectedOnWeb && difference > 0) awards.push({index,kind:'difference',gems:difference,coins:0});
      } else if (!state.ach?.[index] && handoff.hidden[index] === true && index >= achievements.length - 10) {
        awards.push({index,kind:'hidden',gems:reward(actual.g),coins:amount(actual.c)});
      }
    });
    const sign7 = handoff.sign7 === true && state.sign?.nw === 6;
    const gems = awards.reduce((total, award) => total + award.gems, sign7 ? 50 : 0);
    return {xp,levels,achievements:awards.length,gems,sign7,awards};
  }

  function mayPrompt(state, key, day) {
    const prompt = record(state).prompt;
    return moments.includes(key) && prompt.seen[key] !== true &&
      (prompt.day !== day || amount(prompt.count) < 3);
  }

  function markPrompt(state, key, day) {
    if (!mayPrompt(state, key, day)) return false;
    const prompt = record(state).prompt;
    if (prompt.day !== day) {
      prompt.day = day;
      prompt.count = 0;
    }
    prompt.seen[key] = true;
    prompt.count = amount(prompt.count) + 1;
    return true;
  }

  return Object.freeze({record, reward, levelCount, pending, mayPrompt, markPrompt});
})();
