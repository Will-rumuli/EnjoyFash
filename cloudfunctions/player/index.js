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

const dataAtOf = d => (d && d.data && d.data.updatedAt) || (d && d.dataAt) || 0;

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
  docs.sort((a, b) => dataAtOf(b) - dataAtOf(a) || (a.createdAt || 0) - (b.createdAt || 0));
  const keep = docs[0];
  const nick = keep.nick || ((docs.find(d => d.nick) || {}).nick || '');
  const avatar = keep.avatar || ((docs.find(d => d.avatar) || {}).avatar || '');
  for (let i = 1; i < docs.length; i++) { try { await db.collection(COL).doc(docs[i]._id).remove(); } catch (e) { } }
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
  let doc = await find(OPENID);

  if (!doc) {
    const data = { openid: OPENID, uuid: uuid(), nick: '', avatar: '', data: event.data || null, dataAt: event.dataAt || 0, createdAt: now, updatedAt: now };
    try {
      const add = await db.collection(COL).add({ data });
      doc = Object.assign({ _id: add._id }, data);
    } catch (e) {
      doc = await find(OPENID);
      if (!doc) return { ok: false, error: 'db', message: (e && (e.errMsg || e.message)) || 'add failed' };
    }
  }

  const patch = {};
  if (event.nick !== undefined) patch.nick = String(event.nick || '').slice(0, 40);
  if (event.avatar !== undefined) patch.avatar = String(event.avatar || '').slice(0, 512);
  // 用客户端存档自带的 updatedAt 比较，避免服务端时间与设备时间混用导致写入被永久拒绝
  const incomingAt = event.data ? (event.data.updatedAt || 0) : 0;
  if (event.data && incomingAt >= ((doc.data && doc.data.updatedAt) || 0)) { patch.data = event.data; patch.dataAt = incomingAt; }
  if (Object.keys(patch).length) {
    patch.updatedAt = now;
    try { await db.collection(COL).doc(doc._id).update({ data: patch }); } catch (e) { }
    Object.assign(doc, patch);
  }

  return { ok: true, openid: OPENID, uuid: doc.uuid, nick: doc.nick || '', avatar: doc.avatar || '', hasSave: !!doc.data, data: doc.data || null, dataAt: dataAtOf(doc), serverNow: now };
};
