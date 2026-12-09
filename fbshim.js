/* =====================================================================
   Lớp nối Firebase cho Phần mềm kiểm tra Toán
   Cung cấp cho phần mềm: kho dữ liệu (Cloud Firestore), danh tính
   (Firebase Authentication) và tải tệp — theo đúng giao diện phần mềm
   dùng khi chạy trên Claude, nên mã phần mềm không phải sửa.
   Học sinh/sinh viên: đăng nhập ẩn danh tự động, rồi dùng tài khoản
   giáo viên cấp cho ca kiểm tra. Giáo viên: đăng nhập email + mật khẩu.
   ===================================================================== */
(function(){
"use strict";
const CFG=window.FIREBASE_CONFIG||{};
const ADM=(window.ADMIN_EMAILS||[]).map(e=>String(e).trim().toLowerCase()).filter(Boolean);
const configured=!!(CFG.apiKey&&CFG.projectId&&!/^(DAN|PASTE)|x{4}/i.test(String(CFG.apiKey)));

/* --- tải tệp: lưu thẳng về máy --- */
const MIME={json:"application/json",csv:"text/csv;charset=utf-8",html:"text/html;charset=utf-8",tex:"application/x-tex;charset=utf-8",pdf:"application/pdf",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",txt:"text/plain;charset=utf-8"};
const DL=Object.freeze({save:async({filename,data})=>{const ext=String(filename).split(".").pop().toLowerCase();const blob=data instanceof Blob?data:new Blob([typeof data==="string"&&/csv/.test(ext)?"﻿"+data:data],{type:MIME[ext]||"application/octet-stream"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=filename;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},5000)}});

function banner(html,kind){const go=()=>{let b=document.getElementById("fbNote");if(!b){b=document.createElement("div");b.id="fbNote";b.style.cssText="padding:10px 16px;font:14px/1.5 system-ui,sans-serif;text-align:center";document.body.prepend(b)}b.style.background=kind==="err"?"#FBE7E0":"#E3ECFA";b.style.color=kind==="err"?"#9a2f12":"#163f86";b.innerHTML=html};document.body?go():document.addEventListener("DOMContentLoaded",go)}

if(!configured){window.fbLoginPage=box=>{box.innerHTML='<div class="card" style="max-width:440px;margin:40px auto;padding:24px"><h2 style="margin:0 0 8px;font-size:20px">Đăng nhập giáo viên</h2><p class="muted">Phần mềm chưa kết nối Firebase nên chưa đăng nhập được. Mở tệp <b>firebase-config.js</b> và dán cấu hình dự án (xem HUONG-DAN.md).</p></div>'};window.claude=Object.freeze({use:async n=>n==="downloads"?DL:null});banner("Phần mềm chưa được kết nối Firebase: mở tệp <b>firebase-config.js</b> và dán cấu hình của dự án (xem HUONG-DAN.md).","err");return}

firebase.initializeApp(CFG);
const auth=firebase.auth(),fs=firebase.firestore();

/* --- Firestore không nhận mảng lồng mảng và giá trị undefined: mã hóa/giải mã trong suốt --- */
const own=Object.prototype.hasOwnProperty;
function enc(v,inArr){if(v===undefined||typeof v==="function")return inArr?null:undefined;if(typeof v==="number")return isFinite(v)?v:null;if(v===null||typeof v!=="object")return v;
 if(Array.isArray(v)){const a=v.map(x=>{const y=enc(x,true);return y===undefined?null:y});return inArr?{__arr:a}:a}
 const o={};for(const k in v){if(!own.call(v,k))continue;const y=enc(v[k],false);if(y!==undefined)o[k===""?"__empty":k]=y}return o}
function dec(v){if(v===null||typeof v!=="object")return v;if(Array.isArray(v))return v.map(dec);if(typeof v.toMillis==="function")return v.toMillis();const ks=Object.keys(v);if(ks.length===1&&ks[0]==="__arr"&&Array.isArray(v.__arr))return v.__arr.map(dec);const o={};for(const k of ks)o[k==="__empty"?"":k]=dec(v[k]);return o}
const CODE={"permission-denied":"invalid_argument","unauthenticated":"invalid_argument","invalid-argument":"invalid_argument","resource-exhausted":"resource_exhausted","unavailable":"unavailable","deadline-exceeded":"unavailable","not-found":"invalid_argument"};
const err=e=>({code:CODE[e&&e.code]||"unavailable",message:(e&&e.message)||"Lỗi kết nối"});
const denied=e=>e&&(e.code==="permission-denied"||e.code==="unauthenticated");
const snapOf=s=>Object.freeze({id:s.id,exists:s.exists,data:()=>s.exists?dec(s.data()):undefined,metadata:{fromCache:s.metadata.fromCache,hasPendingWrites:s.metadata.hasPendingWrites}});
const missing=id=>Object.freeze({id,exists:false,data:()=>undefined,metadata:{fromCache:false,hasPendingWrites:false}});
const qOf=q=>{const docs=q.docs.map(snapOf);return Object.freeze({docs,size:docs.length,empty:!docs.length,docChanges:()=>[],metadata:{fromCache:q.metadata.fromCache,hasPendingWrites:q.metadata.hasPendingWrites}})};
const emptyQ=Object.freeze({docs:[],size:0,empty:true,docChanges:()=>[],metadata:{fromCache:false,hasPendingWrites:false}});
function docRef(r){return Object.freeze({id:r.id,path:r.path,
 get:()=>r.get().then(snapOf,e=>{if(denied(e))return missing(r.id);throw err(e)}),
 set:d=>r.set(enc(d,false)).catch(e=>{throw err(e)}),
 update:d=>r.set(enc(d,false),{merge:true}).catch(e=>{throw err(e)}),
 delete:()=>r.delete().catch(e=>{throw err(e)}),
 onSnapshot:(next,bad)=>r.onSnapshot(s=>next(snapOf(s)),e=>{if(denied(e))next(missing(r.id));else bad&&bad(err(e))}),
 collection:p=>colRef(r.collection(p))})}
function queryOf(q){return{where:(f,op,v)=>queryOf(q.where(f,op,v)),orderBy:(f,d)=>queryOf(q.orderBy(f,d||"asc")),limit:n=>queryOf(q.limit(n)),
 get:()=>q.get().then(qOf,e=>{if(denied(e))return emptyQ;throw err(e)}),
 onSnapshot:(next,bad)=>q.onSnapshot(s=>next(qOf(s)),e=>{if(denied(e))next(emptyQ);else bad&&bad(err(e))})}}
function colRef(c){return Object.freeze({...queryOf(c),path:c.path,doc:id=>docRef(id?c.doc(id):c.doc()),add:async d=>{const r=c.doc();await r.set(enc(d,false)).catch(e=>{throw err(e)});return docRef(r)}})}
const DB=Object.freeze({doc:p=>docRef(fs.doc(p)),collection:p=>colRef(fs.collection(p))});

/* --- danh tính & vai trò: Admin (quản trị) / Giáo viên --- */
const mailOf=u=>u&&!u.isAnonymous&&u.email?u.email.toLowerCase():"";
let CUR=null,ROLE=null,STAFF=null;
async function roleOf(u){const e=mailOf(u);STAFF=null;if(!e)return null;try{const d=await fs.doc("staff/"+e).get();if(d.exists)STAFF=d.data()}catch(x){}if(ADM.includes(e))return"admin";if(STAFF&&STAFF.active!==false)return STAFF.role==="admin"?"admin":"teacher";return null}
const ready=new Promise(res=>{let done=false;auth.onAuthStateChanged(async u=>{if(u){CUR=u;ROLE=await roleOf(u);if(!done){done=true;res(u)}return}auth.signInAnonymously().catch(e=>{console.error(e);banner("Không đăng nhập được máy chủ (Firebase Authentication). Hãy bật phương thức <b>Ẩn danh</b> trong Firebase và kiểm tra mạng.","err");if(!done){done=true;res(null)}})})});
const staffOK=()=>ROLE==="admin"||ROLE==="teacher";
const USER=Object.freeze({canEdit:async()=>staffOK(),isOwner:()=>ROLE==="admin",can:()=>staffOK()?true:null,id:async()=>CUR?CUR.uid:null,me:async()=>({id:CUR?CUR.uid:null,name:(STAFF&&STAFF.name)||(CUR&&CUR.email)||""}),profiles:async()=>({})});
window.claude=Object.freeze({use:async n=>{const u=await ready;if(!u)return n==="downloads"?DL:null;return n==="db"?DB:n==="user"?USER:n==="downloads"?DL:null}});
window.fbRole=()=>ROLE;

/* --- giao diện --- */
function el(h){const t=document.createElement("template");t.innerHTML=h.trim();return t.content.firstChild}
const escH=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const ROLEN={admin:"Admin",teacher:"Giáo viên"};
async function doLogin(em,pw,m){m.style.color="";m.textContent="Đang đăng nhập…";try{const r=await auth.signInWithEmailAndPassword(em.trim(),pw);const role=await roleOf(r.user);if(!role){m.textContent=STAFF&&STAFF.active===false?"Tài khoản này đang bị khóa. Hãy liên hệ Admin.":"Tài khoản này chưa được Admin cấp quyền giáo viên.";await auth.signOut();return}m.style.color="var(--good)";m.textContent="Đăng nhập thành công, đang mở khu vực giáo viên…";location.reload()}catch(e){m.textContent=/wrong-password|invalid-credential|user-not-found|invalid-login|invalid-email/.test(e.code||"")?"Email hoặc mật khẩu không đúng.":e.code==="auth/too-many-requests"?"Thử sai quá nhiều lần, hãy đợi ít phút.":e.code==="auth/network-request-failed"?"Mất kết nối mạng, hãy thử lại.":"Không đăng nhập được: "+(e.code||e.message)}}
async function doReset(em,m){em=em.trim();if(!em){m.style.color="";m.textContent="Nhập email trước rồi bấm Quên mật khẩu.";return}try{await auth.sendPasswordResetEmail(em);m.style.color="var(--good)";m.textContent="Đã gửi thư đặt lại mật khẩu tới "+em+". Hãy kiểm tra hộp thư (cả mục Thư rác)."}catch(e){m.style.color="";m.textContent="Không gửi được thư đặt lại mật khẩu. Kiểm tra lại email."}}
/* trang đăng nhập hiện khi bấm "Giáo viên" mà chưa đăng nhập */
window.fbLoginPage=box=>{box.innerHTML=`<div style="display:grid;place-items:center;min-height:60vh;padding:24px 0"><form class="card" id="fbLP" style="width:100%;max-width:420px;padding:28px 26px;display:grid;gap:14px" novalidate>
 <div><span class="eyebrow">Khu vực giáo viên</span><h1 style="font-size:24px;margin:4px 0 6px">Đăng nhập</h1><p class="muted" style="margin:0;font-size:13.5px;line-height:1.5">Dành cho Admin và giáo viên. Tài khoản do Admin cấp.</p></div>
 <div class="field"><label for="lpEm">Email</label><input class="input" id="lpEm" type="email" autocomplete="username" placeholder="gv@truong.edu.vn" required></div>
 <div class="field"><label for="lpPw">Mật khẩu</label><div style="display:flex;gap:6px"><input class="input" id="lpPw" type="password" autocomplete="current-password" required style="flex:1"><button type="button" class="btn ghost sm" id="lpEye" aria-pressed="false" style="white-space:nowrap">Hiện</button></div></div>
 <div class="vmsg err" id="lpMsg" role="alert" style="min-height:1.2em;font-size:13.5px"></div>
 <button class="btn primary" type="submit" style="width:100%;justify-content:center;padding:10px">Đăng nhập</button>
 <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:13.5px"><button type="button" class="btn ghost sm" id="lpReset">Quên mật khẩu?</button><button type="button" class="btn ghost sm" id="lpBack">← Về phòng thi (học sinh)</button></div>
 <p class="muted" style="margin:0;font-size:12.5px;line-height:1.5;border-top:1px solid var(--line);padding-top:12px">Học sinh, sinh viên không đăng nhập ở đây: các em dùng tên đăng nhập và mật khẩu của ca kiểm tra ở màn hình <b>Học sinh</b>.</p></form></div>`;
 const f=box.querySelector("#fbLP"),m=f.querySelector("#lpMsg"),em=f.querySelector("#lpEm"),pw=f.querySelector("#lpPw");
 try{const last=localStorage.getItem("fbLastEmail");if(last){em.value=last;pw.focus()}else em.focus()}catch(x){em.focus()}
 f.querySelector("#lpEye").onclick=e=>{const sh=pw.type==="password";pw.type=sh?"text":"password";e.currentTarget.textContent=sh?"Ẩn":"Hiện";e.currentTarget.setAttribute("aria-pressed",sh)};
 f.querySelector("#lpReset").onclick=()=>doReset(em.value,m);
 f.querySelector("#lpBack").onclick=()=>{const b=document.getElementById("roleSV");b&&b.click()};
 f.onsubmit=ev=>{ev.preventDefault();if(!em.value.trim()||!pw.value){m.style.color="";m.textContent="Nhập email và mật khẩu.";return}try{localStorage.setItem("fbLastEmail",em.value.trim())}catch(x){}doLogin(em.value,pw.value,m)}};
function loginModal(){const sc=el(`<div class="scrim"><form class="modal" role="dialog" aria-modal="true" aria-label="Đăng nhập Admin hoặc giáo viên"><h3>Đăng nhập Admin / Giáo viên</h3><p class="muted" style="margin:0;font-size:13.5px">Dành cho quản trị viên và giáo viên. Học sinh, sinh viên không đăng nhập ở đây: các em dùng tên đăng nhập, mật khẩu của ca kiểm tra ở màn hình chính.</p><div class="field"><label for="fbEm">Email</label><input class="input" id="fbEm" type="email" autocomplete="username" required></div><div class="field"><label for="fbPw">Mật khẩu</label><input class="input" id="fbPw" type="password" autocomplete="current-password" required></div><div class="vmsg err" id="fbErr" role="alert"></div><div class="acts"><button type="button" class="btn ghost" data-r>Quên mật khẩu</button><button type="button" class="btn" data-x>Hủy</button><button class="btn primary" type="submit">Đăng nhập</button></div></form></div>`);
 document.body.append(sc);const f=sc.querySelector("form"),m=sc.querySelector("#fbErr");sc.querySelector("#fbEm").focus();sc.querySelector("[data-x]").onclick=()=>sc.remove();
 sc.querySelector("[data-r]").onclick=()=>doReset(sc.querySelector("#fbEm").value,m);
 f.onsubmit=ev=>{ev.preventDefault();doLogin(sc.querySelector("#fbEm").value,sc.querySelector("#fbPw").value,m)}}
function genPass(){const C="abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789",a=new Uint32Array(10);crypto.getRandomValues(a);return[...a].map(x=>C[x%C.length]).join("")}
async function createAuthUser(email,pw){const sec=firebase.initializeApp(CFG,"tao-tk-"+Date.now());try{await sec.auth().createUserWithEmailAndPassword(email,pw);await sec.auth().signOut();return true}catch(e){if(e.code==="auth/email-already-in-use")return false;throw e}finally{try{await sec.delete()}catch(x){}}}
function staffModal(){const sc=el(`<div class="scrim"><div class="modal" role="dialog" aria-modal="true" aria-label="Quản lý tài khoản" style="max-width:760px"><h3>Quản lý tài khoản Admin và giáo viên</h3>
 <p class="muted" style="margin:0;font-size:13.5px"><b>Admin</b>: quản lý tài khoản giáo viên và toàn bộ dữ liệu. <b>Giáo viên</b>: tạo ca kiểm tra, cấp tài khoản học sinh, ra đề, quản lý ngân hàng câu hỏi, chấm bài, xem thống kê. Admin gốc (trong <code>firebase-config.js</code>) luôn có quyền Admin.</p>
 <form id="stAdd" class="fgrid" style="border:1px solid var(--line);border-radius:10px;padding:12px"><div class="field"><label for="stName">Họ và tên</label><input class="input" id="stName" required placeholder="Nguyễn Văn A"></div><div class="field"><label for="stEm">Email đăng nhập</label><input class="input" id="stEm" type="email" required placeholder="gv@truong.edu.vn"></div><div class="field"><label for="stRole">Vai trò</label><select class="input" id="stRole"><option value="teacher">Giáo viên</option><option value="admin">Admin</option></select></div><div class="field"><label for="stUnit">Đơn vị / bộ môn (không bắt buộc)</label><input class="input" id="stUnit"></div><div class="span2" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn primary" type="submit">Tạo tài khoản</button><span class="muted" style="font-size:12.5px">Phần mềm tạo mật khẩu ban đầu, chỉ hiện một lần. Giáo viên nên đổi mật khẩu bằng nút “Quên mật khẩu”.</span></div></form>
 <div id="stOut"></div><div class="tblw"><table class="data"><thead><tr><th>Họ tên</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th></th></tr></thead><tbody id="stList"><tr><td colspan="5" class="muted">Đang tải…</td></tr></tbody></table></div>
 <div class="acts"><button class="btn" data-x>Đóng</button></div></div></div>`);document.body.append(sc);sc.querySelector("[data-x]").onclick=()=>{un&&un();sc.remove()};
 const out=sc.querySelector("#stOut");const say=(h,ok)=>{out.innerHTML=`<div role="status" style="padding:9px 12px;border-radius:8px;margin:8px 0;font-size:13.5px;line-height:1.5;background:var(${ok?"--good-soft":"--mark-soft"});color:var(${ok?"--good":"--mark"})">${h}</div>`};
 const draw=list=>{const rows=[...ADM.map(e=>({id:e,name:"(Admin gốc)",role:"admin",active:true,root:true})),...list.filter(x=>!ADM.includes(x.id))];sc.querySelector("#stList").innerHTML=rows.map(x=>`<tr><td>${escH(x.name||"—")}${x.unit?`<br><span class="muted" style="font-size:12px">${escH(x.unit)}</span>`:""}</td><td>${escH(x.id)}</td><td>${x.root?"Admin":`<select class="input" data-role="${escH(x.id)}" style="width:auto;padding:4px 8px"><option value="teacher" ${x.role!=="admin"?"selected":""}>Giáo viên</option><option value="admin" ${x.role==="admin"?"selected":""}>Admin</option></select>`}</td><td>${x.active===false?'<span class="chip bad">Đã khóa</span>':'<span class="chip good">Hoạt động</span>'}</td><td style="white-space:nowrap">${x.root?"":`<button class="btn sm" data-reset="${escH(x.id)}">Gửi thư đặt lại mật khẩu</button> <button class="btn sm" data-lock="${escH(x.id)}">${x.active===false?"Mở khóa":"Khóa"}</button> <button class="btn sm ghost" data-del="${escH(x.id)}">Xóa</button>`}</td></tr>`).join("");
  sc.querySelectorAll("[data-role]").forEach(s=>s.onchange=async()=>{if(s.dataset.role===mailOf(CUR)&&s.value!=="admin"&&!confirmSelf())return(s.value="admin");try{await fs.doc("staff/"+s.dataset.role).set({role:s.value,updatedAt:Date.now()},{merge:true});say("Đã đổi vai trò.",1)}catch(e){say("Không đổi được: "+e.message)}});
  sc.querySelectorAll("[data-reset]").forEach(b=>b.onclick=async()=>{try{await auth.sendPasswordResetEmail(b.dataset.reset);say("Đã gửi thư đặt lại mật khẩu tới "+escH(b.dataset.reset)+".",1)}catch(e){say("Không gửi được thư: "+e.message)}});
  sc.querySelectorAll("[data-lock]").forEach(b=>b.onclick=async()=>{const x=list.find(y=>y.id===b.dataset.lock);if(b.dataset.lock===mailOf(CUR))return say("Không tự khóa tài khoản đang dùng.");try{await fs.doc("staff/"+b.dataset.lock).set({active:x.active===false,updatedAt:Date.now()},{merge:true})}catch(e){say("Không đổi được: "+e.message)}});
  sc.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{if(b.dataset.del===mailOf(CUR))return say("Không tự xóa tài khoản đang dùng.");if(!window.confirm("Xóa quyền của "+b.dataset.del+"? Người này sẽ không đăng nhập quản lý được nữa (dữ liệu đã tạo vẫn giữ nguyên)."))return;try{await fs.doc("staff/"+b.dataset.del).delete();say("Đã xóa quyền của "+escH(b.dataset.del)+".",1)}catch(e){say("Không xóa được: "+e.message)}})};
 const confirmSelf=()=>window.confirm("Bạn sẽ mất quyền Admin của chính mình. Tiếp tục?");
 const un=fs.collection("staff").onSnapshot(q=>draw(q.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(a.name).localeCompare(String(b.name),"vi"))),e=>say("Không đọc được danh sách: "+e.message));
 sc.querySelector("#stAdd").onsubmit=async ev=>{ev.preventDefault();const name=sc.querySelector("#stName").value.trim(),email=sc.querySelector("#stEm").value.trim().toLowerCase(),role=sc.querySelector("#stRole").value,unit=sc.querySelector("#stUnit").value.trim();const btn=ev.target.querySelector("button[type=submit]");btn.disabled=true;
  try{const pw=genPass();const made=await createAuthUser(email,pw);await fs.doc("staff/"+email).set({name,role,unit,active:true,createdAt:Date.now(),createdBy:mailOf(CUR)});
   say(made?`Đã tạo tài khoản <b>${ROLEN[role]}</b> cho ${escH(name)}: email <b>${escH(email)}</b>, mật khẩu ban đầu <b class="num" style="font-size:15px">${pw}</b>. Hãy ghi lại và gửi riêng cho người dùng (mật khẩu chỉ hiện lần này).`:`Email ${escH(email)} đã có tài khoản đăng nhập; đã cấp quyền <b>${ROLEN[role]}</b>. Người dùng đăng nhập bằng mật khẩu cũ, hoặc bấm “Gửi thư đặt lại mật khẩu”.`,1);ev.target.reset()}
  catch(e){say(e.code==="auth/invalid-email"?"Email không hợp lệ.":e.code==="auth/operation-not-allowed"?"Chưa bật phương thức Email/Password trong Firebase Authentication.":"Không tạo được: "+escH(e.message))}finally{btn.disabled=false}}}
async function mountBar(){const u=await ready;const w=document.querySelector(".bar .wrap");if(!w||document.getElementById("fbAuth"))return;
 const st=staffOK();if(!st)return;const b=st?el(`<span id="fbAuth" style="display:inline-flex;gap:8px;align-items:center;font-size:13px;flex-wrap:wrap"><span class="chip acc" title="${escH(u.email)}">${ROLEN[ROLE]} · ${escH((STAFF&&STAFF.name)||u.email)}</span>${ROLE==="admin"?'<button class="btn sm" id="fbStaff">Quản lý tài khoản</button>':""}<button class="btn sm" id="fbOut">Đăng xuất</button></span>`):el(`<button class="btn sm" id="fbAuth" title="Dành cho Admin và giáo viên">Đăng nhập Admin / Giáo viên</button>`);
 w.insertBefore(b,w.querySelector(".seg"));if(st){b.querySelector("#fbOut").onclick=async()=>{await auth.signOut();location.reload()};const sb=b.querySelector("#fbStaff");if(sb)sb.onclick=staffModal}else b.onclick=loginModal}
document.readyState==="loading"?document.addEventListener("DOMContentLoaded",mountBar):mountBar();
})();
