/* 奶娃Jump 排行榜鉴权替身：直接用本站账号（或自动建游客），不再请求 Supabase */
'use strict';
var LTZ_NJ_KEY = 'ltz.nj.token';

function ltzSiteToken() {
  try {
    return localStorage.getItem('token') || localStorage.getItem('guestToken') || localStorage.getItem(LTZ_NJ_KEY) || '';
  } catch (e) { return ''; }
}

function ltzPlayerId(token) {
  var h = 0;
  for (var i = 0; i < token.length; i++) h = ((h << 5) - h + token.charCodeAt(i)) | 0;
  return 'ltz' + (h >>> 0).toString(36);
}

function ltzSession(token) {
  return { access_token: token, user: { id: ltzPlayerId(token) } };
}

export class AuthClient {
  constructor() { this.ready = null; }

  _ensure() {
    if (this.ready) return this.ready;
    var self = this;
    this.ready = (async function () {
      var t = ltzSiteToken();
      if (t) return ltzSession(t);
      var r = await fetch('/api/auth/guest', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
      });
      if (!r.ok) throw new Error('guest_auth_failed');
      var d = await r.json();
      if (!d.token) throw new Error('guest_auth_failed');
      try { localStorage.setItem(LTZ_NJ_KEY, d.token); } catch (e) {}
      return ltzSession(d.token);
    })().catch(function (e) { self.ready = null; throw e; });
    return this.ready;
  }

  async getSession() {
    try { return { data: { session: await this._ensure() }, error: null }; }
    catch (e) { return { data: { session: null }, error: e }; }
  }

  async signInAnonymously() { return this.getSession(); }

  async refreshSession() { return this.getSession(); }
}
