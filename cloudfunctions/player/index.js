'use strict';
// cloudfunctions/player — 玩家账号与云存档。
// 每个微信号（openid）对应 players 集合中的唯一文档；首次登录时生成唯一 uuid。
// action: login / profile / save，统一返回 uuid、昵称、头像、云存档与 dataAt。
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const COL = 'players';

function uuid() {
  const s = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx';
  return s.replace(/[xy]/g, c => { const v = (Math.random() * 16) | 0; return (c === 'x' ? v : (v & 0x3) | 0x8).toString(16); });
}

// 服务端时间才是权威：写库统一盖服务端 now；读取历史数据时把“未来时间戳”钳到 now，
// 避免设备时间错乱留下的脏时间戳永久压过之后所有正常存档。
const capAt = v => Math.min(v || 0, Date.now());
const dataAtOf = d => capAt((d && d.data && d.data.updatedAt) || (d && d.dataAt) || 0);

// 客户端存档（src/save.js）的顶层字段白名单：不在清单里的键一律丢弃，
// 避免 d 随版本累积任意键把单文档撑到 1MB 上限。
const SAVE_KEYS = ['name', 'lv', 'exp', 'coins', 'gems', 'energy', 'energyAt', 'inv', 'seen', 'caught', 'rod', 'hook',
  'ownRods', 'ownHooks', 'baits', 'bait', 'items', 'sound', 'best', 'broken', 'sign', 'uuid', 'updatedAt', 'syncAt',
  'skipLogin', 'privacyAgreed', 'loginPrompted', 'cloudAsked', 'diary', 'rec', 'q', 'tune',
  'tank', 'rot', 'bestLv', 'gq', 'tut'];
const MAX_BYTES = 800 * 1024;
const byteLen = s => (typeof Buffer !== 'undefined' && Buffer.byteLength) ? Buffer.byteLength(s, 'utf8') : s.length;

// 校验并裁剪客户端上传的存档：必须是普通对象（非数组），只保留白名单字段，
// 序列化后超过 800KB 视为不可重试的业务失败（err: TOO_LARGE）。
function checkSave(src) {
  if (!src || typeof src !== 'object' || Array.isArray(src)) return { err: 'INVALID_DATA' };
  const picked = {};
  for (const k of SAVE_KEYS) if (src[k] !== undefined) picked[k] = src[k];
  let json = '';
  try { json = JSON.stringify(picked); } catch (e) { return { err: 'INVALID_DATA' }; }
  if (byteLen(json) > MAX_BYTES) return { err: 'TOO_LARGE' };
  // 用序列化结果回读，保证落库内容与校验过的体积完全一致
  return { data: JSON.parse(json) };
}

async function findAll(openid) {
  const r = await db.collection(COL).where({ openid: openid }).limit(100).get();
  return (r && r.data) || [];
}

// 早期并发 login 可能给同一个 openid 建出多份文档，而 where().limit(1) 取到哪份是不固定的，
// 表现就是同一个账号“时好时坏”。这里统一取存档最新的文档为唯一档案，其余删除，
// 并把其余文档里已有的昵称/头像补到保留的文档上。
async function find(openid) {
  let docs;
  try { docs = await findAll(openid); }
  catch (e) {
    // 首次部署时集合可能还不存在：自动创建后重试一次
    if (!/not exist|NOT_EXIST/i.test((e && (e.errMsg || e.message)) || '')) return null;
    try { await db.createCollection(COL); } catch (e2) { }
    try { docs = await findAll(openid); } catch (e3) { return null; }
  }
  if (!docs.length) return null;
  // 排序必须完全确定：先按存档时间，再按创建时间，最后用 _id 兜底。
  // 否则两份时间戳相同（例如都被钳到 now）的文档会在两次登录之间来回切换，
  // uuid 跟着变，本机账号档/修理记录全部对不上，表现就是“修好的鱼竿又坏了”。
  docs.sort((a, b) => dataAtOf(b) - dataAtOf(a) || (a.createdAt || 0) - (b.createdAt || 0) || String(a._id).localeCompare(String(b._id)));
  const keep = docs[0];
  const nick = keep.nick || ((docs.find(d => d.nick) || {}).nick || '');
  const avatar = keep.avatar || ((docs.find(d => d.avatar) || {}).avatar || '');
  // 只清理创建超过 1 分钟的重复文档，避免与并发 login 抢删刚建好的档案
  const cutoff = Date.now() - 60000;
  for (let i = 1; i < docs.length; i++) { if ((docs[i].createdAt || 0) < cutoff) { try { await db.collection(COL).doc(docs[i]._id).remove(); } catch (e) { } } }
  if (nick !== (keep.nick || '') || avatar !== (keep.avatar || '')) {
    keep.nick = nick; keep.avatar = avatar;
    try { await db.collection(COL).doc(keep._id).update({ data: { nick: nick, avatar: avatar } }); } catch (e) { }
  }
  return keep;
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext();
  const action = event.action || 'login';
  const now = Date.now();

  // 存档先校验再落库：结构非法 / 体积超限直接返回不可重试的业务失败，绝不把整对象 _.set 进文档
  let saveData = null;
  if (event.data) {
    const c = checkSave(event.data);
    if (c.err) return { ok: false, ver: 3, err: c.err, error: c.err === 'TOO_LARGE' ? 'too_large' : 'invalid', message: c.err === 'TOO_LARGE' ? 'save exceeds 800KB' : 'data must be a plain object', serverNow: now };
    saveData = c.data;
  }

  let doc = await find(OPENID);

  if (!doc) {
    // 时间戳一律用服务端 now，不信任客户端传值
    const data = { openid: OPENID, uuid: uuid(), nick: '', avatar: '', data: saveData ? Object.assign({}, saveData, { updatedAt: now }) : null, dataAt: saveData ? now : 0, createdAt: now, updatedAt: now };
    try {
      const add = await db.collection(COL).add({ data });
      doc = Object.assign({ _id: add._id }, data);
    } catch (e) {
      doc = await find(OPENID);
      if (!doc) return { ok: false, ver: 3, error: 'db', message: (e && (e.errMsg || e.message)) || 'add failed' };
    }
  }

  // 脏数据修复：云档时间戳落在未来（旧版本或设备时间错乱写入）会让云端一直“比本机新”，
  // 本机修复/购买都会被下一次启动覆盖回去。检测到就钳到服务端 now，并通知客户端以本机存档为准。
  let healed = false;
  if (doc.data && (doc.data.updatedAt || 0) > now + 60000) {
    healed = true;
    const fixed = Object.assign({}, doc.data, { updatedAt: now });
    doc.data = fixed; doc.dataAt = now;
    try { await db.collection(COL).doc(doc._id).update({ data: { data: db.command.set(fixed), dataAt: now, updatedAt: now } }); } catch (e) { }
  }

  const patch = {};
  if (event.nick !== undefined) patch.nick = String(event.nick || '').slice(0, 40);
  if (event.avatar !== undefined) patch.avatar = String(event.avatar || '').slice(0, 512);
  // 云档以“最后一次写入”为准：客户端启动时已经决定用本机还是云端（见 cloud.js boot），
  // 这里不再用设备时间做比较，统一用服务端时间落库，客户端用它作为同步点。
  if (saveData) {
    patch.data = Object.assign({}, saveData, { updatedAt: now }); patch.dataAt = now;
  }
  let wrote = true, writeErr = '';
  if (Object.keys(patch).length) {
    patch.updatedAt = now;
    // 一定要检查 update 的真实结果：旧实现把异常吞掉再在内存里 Object.assign，
    // 会“返回成功但数据库没变”。客户端据此清掉待上传标记，重新登录就又回到旧档。
    wrote = await writeDoc(doc._id, patch);
    if (!wrote) {
      // 文档可能被并发 login 的重复清理删掉了：按 openid 重新定位后重试一次
      const again = await find(OPENID);
      if (again) { doc = again; wrote = await writeDoc(doc._id, patch); }
    }
    if (wrote) Object.assign(doc, patch); else writeErr = 'update failed';
  }

  // 回包以数据库里的真实内容为准（重新读一次），绝不能把内存中合并的结果当成已落库
  let stored = doc;
  try { const g = await db.collection(COL).doc(doc._id).get(); if (g && g.data) stored = g.data; } catch (e) { }
  const outAt = dataAtOf(stored), outData = stored.data ? Object.assign({}, stored.data, { updatedAt: outAt }) : null;
  const out = { ok: true, ver: 3, openid: OPENID, uuid: stored.uuid, nick: stored.nick || '', avatar: stored.avatar || '', hasSave: !!stored.data, data: outData, dataAt: outAt, healed: healed, serverNow: now };
  // 任何写入（存档 / 昵称 / 头像）没真正落库都要如实返回 ok:false，客户端据此停止重试并提示“仅本机生效”
  if (!wrote) { out.ok = false; out.error = 'write'; out.message = writeErr; }
  return out;
}

// 写库并返回是否真的写成功（stats.updated 为 0 表示文档不存在）
// 关键：云数据库 update 对“对象字段”是合并语义，新值为空对象（修好竿后的 broken:{}）会被忽略，
// 导致金币扣了、broken 却还留在云端。必须用 _.set 强制整体替换对象字段。
async function writeDoc(id, patch) {
  const _ = db.command, body = {};
  for (const k in patch) body[k] = (patch[k] !== null && typeof patch[k] === 'object') ? _.set(patch[k]) : patch[k];
  try {
    const r = await db.collection(COL).doc(id).update({ data: body });
    const n = r && r.stats ? (r.stats.updated === undefined ? 1 : r.stats.updated) : 1;
    return n !== 0;
  } catch (e) { return false; }
};
